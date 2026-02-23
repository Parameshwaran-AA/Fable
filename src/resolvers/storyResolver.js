const { PubSub } = require("graphql-subscriptions");
const Story = require("../models/Story");
const User = require("../models/User");
const Notification = require("../models/Notification");
const { requireAuth } = require("../middleware/auth");
const { cache } = require("../config/redis");
const { getElastic } = require("../config/elasticsearch");
const { sendTopicNotification } = require("../config/firebase");

const pubsub = new PubSub();
const STORY_LIKED = "STORY_LIKED";
const NEW_CHAPTER = "NEW_CHAPTER_PUBLISHED";

const storyResolvers = {
  Query: {
    story: async (_, { slug }, context) => {
      const cacheKey = `story:slug:${slug}`;
      const cached = await cache.get(cacheKey);
      if (cached) {
        return {
          ...cached,
          isLikedByMe: context.user ? cached.likes?.includes(context.user._id.toString()) : false,
          isBookmarkedByMe: context.user ? cached.bookmarks?.includes(context.user._id.toString()) : false,
        };
      }
      const story = await Story.findOne({ slug }).populate("author", "-password");
      if (!story) throw new Error("Story not found");

      // Increment views
      story.viewsCount += 1;
      await story.save();

      await cache.set(cacheKey, story.toObject(), 120);
      return {
        ...story.toObject(),
        chapterCount: story.chapters.length,
        isLikedByMe: context.user ? story.likes.includes(context.user._id) : false,
        isBookmarkedByMe: context.user ? story.bookmarks.includes(context.user._id) : false,
      };
    },

    stories: async (_, { genre, status, tags, authorId, page = 1, limit = 20, sortBy = "publishedAt" }, context) => {
      const query = { status: { $ne: "draft" } };
      if (genre) query.genre = genre;
      if (status) query.status = status;
      if (tags?.length) query.tags = { $in: tags };
      if (authorId) query.author = authorId;

      const skip = (page - 1) * limit;
      const sort = { [sortBy]: -1 };

      const [stories, total] = await Promise.all([
        Story.find(query).sort(sort).skip(skip).limit(limit).populate("author", "username displayName avatarUrl"),
        Story.countDocuments(query),
      ]);

      return {
        stories: stories.map((s) => ({
          ...s.toObject(),
          chapterCount: s.chapters.length,
          isLikedByMe: context.user ? s.likes.includes(context.user._id) : false,
        })),
        hasMore: skip + stories.length < total,
        total,
      };
    },

    featuredStories: async () => {
      const cacheKey = "stories:featured";
      const cached = await cache.get(cacheKey);
      if (cached) return cached;
      const stories = await Story.find({ isFeatured: true, status: { $ne: "draft" } })
        .limit(10)
        .populate("author", "username displayName avatarUrl");
      const result = stories.map((s) => ({ ...s.toObject(), chapterCount: s.chapters.length }));
      await cache.set(cacheKey, result, 600);
      return result;
    },

    trendingStories: async () => {
      const cacheKey = "stories:trending";
      const cached = await cache.get(cacheKey);
      if (cached) return cached;
      const stories = await Story.find({ status: { $ne: "draft" } })
        .sort({ viewsCount: -1, likesCount: -1 })
        .limit(20)
        .populate("author", "username displayName avatarUrl");
      const result = stories.map((s) => ({ ...s.toObject(), chapterCount: s.chapters.length }));
      await cache.set(cacheKey, result, 300);
      return result;
    },

    myStories: async (_, __, context) => {
      const user = requireAuth(context);
      const stories = await Story.find({ author: user._id }).sort({ createdAt: -1 });
      return stories.map((s) => ({ ...s.toObject(), chapterCount: s.chapters.length }));
    },

    bookmarkedStories: async (_, __, context) => {
      const user = requireAuth(context);
      const stories = await Story.find({ bookmarks: user._id, status: { $ne: "draft" } })
        .populate("author", "username displayName avatarUrl");
      return stories.map((s) => ({ ...s.toObject(), chapterCount: s.chapters.length }));
    },

    feed: async (_, { page = 1, limit = 20 }, context) => {
      const user = requireAuth(context);
      const fullUser = await User.findById(user._id);
      const followingIds = fullUser.following;

      const query = { author: { $in: followingIds }, status: { $ne: "draft" } };
      const skip = (page - 1) * limit;

      const [stories, total] = await Promise.all([
        Story.find(query)
          .sort({ publishedAt: -1 })
          .skip(skip)
          .limit(limit)
          .populate("author", "username displayName avatarUrl"),
        Story.countDocuments(query),
      ]);

      return {
        stories: stories.map((s) => ({ ...s.toObject(), chapterCount: s.chapters.length })),
        hasMore: skip + stories.length < total,
        total,
      };
    },
  },

  Mutation: {
    createStory: async (_, args, context) => {
      const user = requireAuth(context);
      const story = await Story.create({ ...args, author: user._id });

      // Update user story count
      await User.findByIdAndUpdate(user._id, { $inc: { storiesCount: 1 } });

      // Index in Elasticsearch
      try {
        await getElastic().index({
          index: "stories",
          id: story._id.toString(),
          document: {
            title: story.title,
            synopsis: story.synopsis,
            genre: story.genre,
            tags: story.tags,
            author: user._id.toString(),
            authorName: user.displayName || user.username,
            status: story.status,
            likesCount: 0,
            viewsCount: 0,
          },
        });
      } catch (e) { /* non-critical */ }

      return { ...story.toObject(), chapterCount: 0 };
    },

    updateStory: async (_, { id, ...args }, context) => {
      const user = requireAuth(context);
      const story = await Story.findOne({ _id: id, author: user._id });
      if (!story) throw new Error("Story not found or unauthorized");

      Object.assign(story, args);
      await story.save();
      await cache.del(`story:slug:${story.slug}`);

      return { ...story.toObject(), chapterCount: story.chapters.length };
    },

    deleteStory: async (_, { id }, context) => {
      const user = requireAuth(context);
      const story = await Story.findOneAndDelete({ _id: id, author: user._id });
      if (!story) throw new Error("Story not found or unauthorized");
      await User.findByIdAndUpdate(user._id, { $inc: { storiesCount: -1 } });
      await cache.del(`story:slug:${story.slug}`);
      try { await getElastic().delete({ index: "stories", id }); } catch (e) { /* non-critical */ }
      return true;
    },

    publishStory: async (_, { id }, context) => {
      const user = requireAuth(context);
      const story = await Story.findOneAndUpdate(
        { _id: id, author: user._id },
        { status: "ongoing", publishedAt: new Date() },
        { new: true }
      ).populate("author", "username displayName avatarUrl");
      if (!story) throw new Error("Story not found or unauthorized");
      await cache.del(`story:slug:${story.slug}`);

      // Notify followers via Firebase topic
      try {
        await sendTopicNotification(
          `author_${user._id}`,
          `New story by ${user.displayName || user.username}`,
          `"${story.title}" is now available to read!`,
          { storyId: id, type: "new_story" }
        );
      } catch (e) { /* non-critical */ }

      return { ...story.toObject(), chapterCount: story.chapters.length };
    },

    addChapter: async (_, { storyId, title, content, order }, context) => {
      const user = requireAuth(context);
      const story = await Story.findOne({ _id: storyId, author: user._id });
      if (!story) throw new Error("Story not found or unauthorized");

      const wordCount = content.trim().split(/\s+/).length;
      const readTime = Math.ceil(wordCount / 200);
      const chapterOrder = order ?? story.chapters.length + 1;

      story.chapters.push({ title, content, order: chapterOrder, wordCount, readTime });
      await story.save();
      await cache.del(`story:slug:${story.slug}`);

      const newChapter = story.chapters[story.chapters.length - 1];

      // Publish subscription event
      pubsub.publish(NEW_CHAPTER, {
        newChapterPublished: { ...story.toObject(), chapterCount: story.chapters.length },
        authorId: user._id.toString(),
      });

      // Notify followers
      try {
        await sendTopicNotification(
          `author_${user._id}`,
          `New chapter in "${story.title}"`,
          `Chapter ${chapterOrder}: ${title}`,
          { storyId, chapterId: newChapter._id.toString(), type: "new_chapter" }
        );
      } catch (e) { /* non-critical */ }

      return newChapter;
    },

    updateChapter: async (_, { storyId, chapterId, ...args }, context) => {
      const user = requireAuth(context);
      const story = await Story.findOne({ _id: storyId, author: user._id });
      if (!story) throw new Error("Story not found or unauthorized");

      const chapter = story.chapters.id(chapterId);
      if (!chapter) throw new Error("Chapter not found");
      Object.assign(chapter, args);
      if (args.content) {
        chapter.wordCount = args.content.trim().split(/\s+/).length;
        chapter.readTime = Math.ceil(chapter.wordCount / 200);
      }
      await story.save();
      await cache.del(`story:slug:${story.slug}`);
      return chapter;
    },

    deleteChapter: async (_, { storyId, chapterId }, context) => {
      const user = requireAuth(context);
      const story = await Story.findOne({ _id: storyId, author: user._id });
      if (!story) throw new Error("Story not found or unauthorized");
      story.chapters.pull(chapterId);
      await story.save();
      await cache.del(`story:slug:${story.slug}`);
      return true;
    },

    likeStory: async (_, { storyId }, context) => {
      const user = requireAuth(context);
      const story = await Story.findById(storyId);
      if (!story) throw new Error("Story not found");

      const alreadyLiked = story.likes.includes(user._id);
      if (alreadyLiked) {
        story.likes.pull(user._id);
        story.likesCount = Math.max(0, story.likesCount - 1);
      } else {
        story.likes.push(user._id);
        story.likesCount += 1;

        // Create notification
        if (story.author.toString() !== user._id.toString()) {
          await Notification.create({
            recipient: story.author,
            sender: user._id,
            type: "like",
            story: storyId,
            message: `${user.displayName || user.username} liked your story "${story.title}"`,
          });
        }
      }
      await story.save();
      await cache.del(`story:slug:${story.slug}`);

      const populated = await Story.findById(storyId).populate("author", "username displayName avatarUrl");
      pubsub.publish(STORY_LIKED, { storyLiked: { ...populated.toObject(), chapterCount: populated.chapters.length }, storyId });

      return { ...populated.toObject(), chapterCount: populated.chapters.length, isLikedByMe: !alreadyLiked };
    },

    bookmarkStory: async (_, { storyId }, context) => {
      const user = requireAuth(context);
      const story = await Story.findById(storyId);
      if (!story) throw new Error("Story not found");

      const bookmarked = story.bookmarks.includes(user._id);
      if (bookmarked) {
        story.bookmarks.pull(user._id);
        story.bookmarksCount = Math.max(0, story.bookmarksCount - 1);
      } else {
        story.bookmarks.push(user._id);
        story.bookmarksCount += 1;
      }
      await story.save();
      return { ...story.toObject(), chapterCount: story.chapters.length, isBookmarkedByMe: !bookmarked };
    },
  },

  Subscription: {
    storyLiked: {
      subscribe: (_, { storyId }) =>
        pubsub.asyncIterator([STORY_LIKED]),
      resolve: (payload) => payload.storyLiked,
    },
    newChapterPublished: {
      subscribe: (_, { authorId }) =>
        pubsub.asyncIterator([NEW_CHAPTER]),
      resolve: (payload) => payload.newChapterPublished,
    },
  },
};

module.exports = storyResolvers;
module.exports.pubsub = pubsub;

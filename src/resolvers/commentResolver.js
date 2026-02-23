const Comment = require("../models/Comment");
const Story = require("../models/Story");
const Notification = require("../models/Notification");
const { requireAuth } = require("../middleware/auth");
const { pubsub } = require("./storyResolver");

const NEW_COMMENT = "NEW_COMMENT";

const commentResolvers = {
  Query: {
    storyComments: async (_, { storyId, page = 1, limit = 20 }) => {
      const skip = (page - 1) * limit;
      return Comment.find({ story: storyId, parentComment: null, isDeleted: false })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate("author", "username displayName avatarUrl")
        .populate({
          path: "replies",
          match: { isDeleted: false },
          populate: { path: "author", select: "username displayName avatarUrl" },
        });
    },
  },

  Mutation: {
    addComment: async (_, { storyId, content, chapterId, parentCommentId }, context) => {
      const user = requireAuth(context);
      const story = await Story.findById(storyId);
      if (!story) throw new Error("Story not found");

      const comment = await Comment.create({
        content,
        author: user._id,
        story: storyId,
        chapterId,
        parentComment: parentCommentId,
      });

      // Add to parent's replies
      if (parentCommentId) {
        await Comment.findByIdAndUpdate(parentCommentId, { $push: { replies: comment._id } });
      }

      // Update story comment count
      await Story.findByIdAndUpdate(storyId, { $inc: { commentsCount: 1 } });

      // Create notification
      const notifRecipient = parentCommentId
        ? (await Comment.findById(parentCommentId)).author
        : story.author;

      if (notifRecipient.toString() !== user._id.toString()) {
        const notif = await Notification.create({
          recipient: notifRecipient,
          sender: user._id,
          type: parentCommentId ? "reply" : "comment",
          story: storyId,
          comment: comment._id,
          message: `${user.displayName || user.username} commented on "${story.title}"`,
        });
        pubsub.publish("NEW_NOTIFICATION", { newNotification: notif, userId: notifRecipient.toString() });
      }

      const populated = await comment.populate("author", "username displayName avatarUrl");
      pubsub.publish(NEW_COMMENT, { newComment: populated, storyId });
      return populated;
    },

    updateComment: async (_, { commentId, content }, context) => {
      const user = requireAuth(context);
      const comment = await Comment.findOne({ _id: commentId, author: user._id });
      if (!comment) throw new Error("Comment not found or unauthorized");
      comment.content = content;
      comment.isEdited = true;
      await comment.save();
      return comment.populate("author", "username displayName avatarUrl");
    },

    deleteComment: async (_, { commentId }, context) => {
      const user = requireAuth(context);
      const comment = await Comment.findOne({ _id: commentId, author: user._id });
      if (!comment) throw new Error("Comment not found or unauthorized");
      comment.isDeleted = true;
      comment.content = "[deleted]";
      await comment.save();
      await Story.findByIdAndUpdate(comment.story, { $inc: { commentsCount: -1 } });
      return true;
    },

    likeComment: async (_, { commentId }, context) => {
      const user = requireAuth(context);
      const comment = await Comment.findById(commentId);
      if (!comment) throw new Error("Comment not found");
      const liked = comment.likes.includes(user._id);
      if (liked) {
        comment.likes.pull(user._id);
        comment.likesCount = Math.max(0, comment.likesCount - 1);
      } else {
        comment.likes.push(user._id);
        comment.likesCount += 1;
      }
      await comment.save();
      return comment.populate("author", "username displayName avatarUrl");
    },
  },

  Subscription: {
    newComment: {
      subscribe: (_, { storyId }) => pubsub.asyncIterator([NEW_COMMENT]),
      resolve: (payload) => payload.newComment,
    },
  },
};

module.exports = commentResolvers;

const { getElastic } = require("../config/elasticsearch");
const { cache } = require("../config/redis");

const searchResolvers = {
  Query: {
    search: async (_, { query, type, page = 1, limit = 20 }) => {
      const cacheKey = `search:${query}:${type}:${page}:${limit}`;
      const cached = await cache.get(cacheKey);
      if (cached) return cached;

      const from = (page - 1) * limit;
      const result = { stories: [], users: [], totalStories: 0, totalUsers: 0 };

      const elastic = getElastic();

      // Full-text search across stories
      if (!type || type === "stories") {
        const storyRes = await elastic.search({
          index: "stories",
          from,
          size: limit,
          query: {
            multi_match: {
              query,
              fields: ["title^3", "synopsis^2", "content", "tags^2", "authorName"],
              fuzziness: "AUTO",
            },
          },
          sort: [{ _score: "desc" }, { likesCount: "desc" }],
        });

        result.totalStories = storyRes.hits.total?.value || 0;
        const storyIds = storyRes.hits.hits.map((h) => h._id);

        if (storyIds.length) {
          const Story = require("../models/Story");
          const stories = await Story.find({ _id: { $in: storyIds } })
            .populate("author", "username displayName avatarUrl");
          // Preserve Elasticsearch score order
          result.stories = storyIds
            .map((id) => stories.find((s) => s._id.toString() === id))
            .filter(Boolean)
            .map((s) => ({ ...s.toObject(), chapterCount: s.chapters.length }));
        }
      }

      // Search users
      if (!type || type === "users") {
        const userRes = await elastic.search({
          index: "users",
          from,
          size: limit,
          query: {
            multi_match: {
              query,
              fields: ["username^3", "displayName^2", "bio"],
              fuzziness: "AUTO",
            },
          },
        });

        result.totalUsers = userRes.hits.total?.value || 0;
        const userIds = userRes.hits.hits.map((h) => h._id);

        if (userIds.length) {
          const User = require("../models/User");
          result.users = await User.find({ _id: { $in: userIds } }).select("-password");
        }
      }

      await cache.set(cacheKey, result, 60); // Cache for 1 minute
      return result;
    },
  },
};

module.exports = searchResolvers;

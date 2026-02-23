const jwt = require("jsonwebtoken");
const User = require("../models/User");
const { requireAuth } = require("../middleware/auth");
const { cache } = require("../config/redis");
const { getElastic } = require("../config/elasticsearch");

const generateToken = (userId) =>
  jwt.sign({ userId }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || "7d" });

const authResolvers = {
  Query: {
    me: async (_, __, context) => {
      const user = requireAuth(context);
      const cacheKey = `user:${user._id}`;
      const cached = await cache.get(cacheKey);
      if (cached) return cached;
      const freshUser = await User.findById(user._id).select("-password");
      await cache.set(cacheKey, freshUser.toSafeObject(), 300);
      return freshUser;
    },

    user: async (_, { username }, context) => {
      const cacheKey = `user:username:${username}`;
      const cached = await cache.get(cacheKey);
      if (cached) return cached;
      const user = await User.findOne({ username, isActive: true }).select("-password");
      if (!user) throw new Error("User not found");

      const result = {
        ...user.toSafeObject(),
        isFollowedByMe: context.user
          ? user.followers.includes(context.user._id)
          : false,
      };
      await cache.set(cacheKey, result, 300);
      return result;
    },
  },

  Mutation: {
    register: async (_, { username, email, password, displayName }) => {
      const existing = await User.findOne({ $or: [{ email }, { username }] });
      if (existing) throw new Error("Email or username already taken");

      const user = await User.create({ username, email, password, displayName });
      const token = generateToken(user._id);

      // Index in Elasticsearch
      try {
        await getElastic().index({
          index: "users",
          id: user._id.toString(),
          document: { username, displayName, bio: "" },
        });
      } catch (e) { /* non-critical */ }

      return { token, user: user.toSafeObject() };
    },

    login: async (_, { email, password }) => {
      const user = await User.findOne({ email, isActive: true });
      if (!user || !user.password) throw new Error("Invalid credentials");
      const valid = await user.comparePassword(password);
      if (!valid) throw new Error("Invalid credentials");

      user.lastSeen = new Date();
      await user.save();

      const token = generateToken(user._id);
      return { token, user: user.toSafeObject() };
    },

    updateProfile: async (_, args, context) => {
      const user = requireAuth(context);
      const updated = await User.findByIdAndUpdate(user._id, args, {
        new: true,
        runValidators: true,
      }).select("-password");
      await cache.del(`user:${user._id}`);
      await cache.del(`user:username:${updated.username}`);

      // Update in Elasticsearch
      try {
        await getElastic().update({
          index: "users",
          id: user._id.toString(),
          doc: { displayName: args.displayName, bio: args.bio },
        });
      } catch (e) { /* non-critical */ }

      return updated;
    },

    updateFcmToken: async (_, { token }, context) => {
      const user = requireAuth(context);
      await User.findByIdAndUpdate(user._id, { fcmToken: token });
      return true;
    },
  },
};

module.exports = authResolvers;

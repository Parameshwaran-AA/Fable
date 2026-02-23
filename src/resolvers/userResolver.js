const User = require("../models/User");
const Notification = require("../models/Notification");
const { requireAuth } = require("../middleware/auth");
const { cache } = require("../config/redis");
const { pubsub } = require("./storyResolver");
const { getFirebase } = require("../config/firebase");

const userResolvers = {
  Mutation: {
    followUser: async (_, { userId }, context) => {
      const me = requireAuth(context);
      if (me._id.toString() === userId) throw new Error("Cannot follow yourself");

      const target = await User.findById(userId);
      if (!target) throw new Error("User not found");

      const alreadyFollowing = target.followers.includes(me._id);
      if (!alreadyFollowing) {
        await User.findByIdAndUpdate(userId, {
          $addToSet: { followers: me._id },
          $inc: { followersCount: 1 },
        });
        await User.findByIdAndUpdate(me._id, {
          $addToSet: { following: userId },
          $inc: { followingCount: 1 },
        });

        // Create notification
        await Notification.create({
          recipient: userId,
          sender: me._id,
          type: "follow",
          message: `${me.displayName || me.username} started following you`,
        });

        // Subscribe user to author's Firebase topic
        try {
          const firebase = getFirebase();
          const targetUser = await User.findById(userId).select("fcmToken");
          if (targetUser?.fcmToken) {
            await firebase.messaging().subscribeToTopic(targetUser.fcmToken, `author_${userId}`);
          }
        } catch (e) { /* non-critical */ }

        pubsub.publish("USER_FOLLOWED", {
          userFollowed: target,
          userId,
        });
      }

      await cache.del(`user:${userId}`);
      await cache.del(`user:username:${target.username}`);

      return User.findById(userId).select("-password");
    },

    unfollowUser: async (_, { userId }, context) => {
      const me = requireAuth(context);
      await User.findByIdAndUpdate(userId, {
        $pull: { followers: me._id },
        $inc: { followersCount: -1 },
      });
      await User.findByIdAndUpdate(me._id, {
        $pull: { following: userId },
        $inc: { followingCount: -1 },
      });

      const target = await User.findById(userId);
      await cache.del(`user:${userId}`);
      await cache.del(`user:username:${target.username}`);

      return target;
    },
  },

  Query: {
    searchUsers: async (_, { query, limit = 10 }) => {
      return User.find(
        { $text: { $search: query }, isActive: true },
        { score: { $meta: "textScore" } }
      )
        .sort({ score: { $meta: "textScore" } })
        .limit(limit)
        .select("-password");
    },
  },

  Subscription: {
    userFollowed: {
      subscribe: (_, { userId }) => pubsub.asyncIterator(["USER_FOLLOWED"]),
      resolve: (payload) => payload.userFollowed,
    },
  },
};

module.exports = userResolvers;

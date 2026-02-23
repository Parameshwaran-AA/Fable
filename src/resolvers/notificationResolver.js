const Notification = require("../models/Notification");
const { requireAuth } = require("../middleware/auth");
const { pubsub } = require("./storyResolver");

const notificationResolvers = {
  Query: {
    myNotifications: async (_, { page = 1, limit = 20 }, context) => {
      const user = requireAuth(context);
      const skip = (page - 1) * limit;
      return Notification.find({ recipient: user._id })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate("sender", "username displayName avatarUrl")
        .populate("story", "title slug")
        .populate("comment", "content");
    },

    unreadNotificationsCount: async (_, __, context) => {
      const user = requireAuth(context);
      return Notification.countDocuments({ recipient: user._id, isRead: false });
    },
  },

  Mutation: {
    markNotificationRead: async (_, { notificationId }, context) => {
      const user = requireAuth(context);
      const notif = await Notification.findOneAndUpdate(
        { _id: notificationId, recipient: user._id },
        { isRead: true },
        { new: true }
      );
      if (!notif) throw new Error("Notification not found");
      return notif;
    },

    markAllNotificationsRead: async (_, __, context) => {
      const user = requireAuth(context);
      await Notification.updateMany({ recipient: user._id, isRead: false }, { isRead: true });
      return true;
    },
  },

  Subscription: {
    newNotification: {
      subscribe: (_, __, context) => {
        if (!context.user) throw new Error("Authentication required");
        return pubsub.asyncIterator(["NEW_NOTIFICATION"]);
      },
      resolve: (payload) => payload.newNotification,
    },
  },
};

module.exports = notificationResolvers;

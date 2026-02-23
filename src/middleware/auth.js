const jwt = require("jsonwebtoken");
const User = require("../models/User");

const authMiddleware = async (authHeader) => {
  const token = authHeader?.replace("Bearer ", "");
  if (!token) return null;

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.userId).select("-password -fcmToken");
    return user?.isActive ? user : null;
  } catch {
    return null;
  }
};

const requireAuth = (context) => {
  if (!context.user) throw new Error("Authentication required");
  return context.user;
};

const requireRole = (context, roles) => {
  const user = requireAuth(context);
  if (!roles.includes(user.role)) throw new Error("Insufficient permissions");
  return user;
};

module.exports = { authMiddleware, requireAuth, requireRole };

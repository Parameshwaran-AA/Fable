const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const userSchema = new mongoose.Schema(
  {
    username: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      minlength: 3,
      maxlength: 30,
      match: /^[a-zA-Z0-9_]+$/,
    },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, minlength: 6 },
    displayName: { type: String, trim: true, maxlength: 60 },
    bio: { type: String, maxlength: 500 },
    avatarUrl: { type: String },
    coverUrl: { type: String },
    role: { type: String, enum: ["reader", "author", "admin"], default: "reader" },
    isVerified: { type: Boolean, default: false },
    fcmToken: { type: String },

    // Social
    followers: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    following: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    followersCount: { type: Number, default: 0 },
    followingCount: { type: Number, default: 0 },

    // Stats
    storiesCount: { type: Number, default: 0 },
    totalLikesReceived: { type: Number, default: 0 },
    totalReadsReceived: { type: Number, default: 0 },

    // Auth
    googleId: { type: String },
    isActive: { type: Boolean, default: true },
    lastSeen: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

// Hash password before save
userSchema.pre("save", async function (next) {
  if (!this.isModified("password") || !this.password) return next();
  this.password = await bcrypt.hash(this.password, 12);
  next();
});

userSchema.methods.comparePassword = async function (candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

userSchema.methods.toSafeObject = function () {
  const obj = this.toObject();
  delete obj.password;
  delete obj.fcmToken;
  return obj;
};

module.exports = mongoose.model("User", userSchema);

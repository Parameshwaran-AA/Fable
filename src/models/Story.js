const mongoose = require("mongoose");
const slugify = require("slugify");

const chapterSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    content: { type: String, required: true },
    order: { type: Number, required: true },
    wordCount: { type: Number, default: 0 },
    readTime: { type: Number, default: 0 }, // minutes
  },
  { timestamps: true }
);

const storySchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 200 },
    slug: { type: String, unique: true },
    synopsis: { type: String, maxlength: 1000 },
    coverUrl: { type: String },

    author: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },

    genre: {
      type: String,
      enum: [
        "Fantasy", "Science Fiction", "Romance", "Mystery", "Thriller",
        "Horror", "Adventure", "Drama", "Comedy", "Historical", "Other",
      ],
      required: true,
    },
    tags: [{ type: String, trim: true, lowercase: true }],

    chapters: [chapterSchema],

    status: {
      type: String,
      enum: ["draft", "ongoing", "completed", "hiatus"],
      default: "draft",
    },

    // Stats
    likesCount: { type: Number, default: 0 },
    viewsCount: { type: Number, default: 0 },
    commentsCount: { type: Number, default: 0 },
    bookmarksCount: { type: Number, default: 0 },
    totalWordCount: { type: Number, default: 0 },

    likes: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    bookmarks: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],

    isFeatured: { type: Boolean, default: false },
    publishedAt: { type: Date },
    maturityRating: { type: String, enum: ["everyone", "teen", "mature"], default: "everyone" },
    language: { type: String, default: "en" },
  },
  { timestamps: true }
);

// Auto-generate slug
storySchema.pre("save", function (next) {
  if (this.isModified("title")) {
    this.slug = slugify(this.title, { lower: true, strict: true }) + "-" + Date.now();
  }
  if (this.isModified("chapters")) {
    this.totalWordCount = this.chapters.reduce((acc, ch) => acc + (ch.wordCount || 0), 0);
  }
  next();
});

storySchema.index({ title: "text", synopsis: "text", tags: "text" });
storySchema.index({ genre: 1, status: 1 });
storySchema.index({ author: 1 });
storySchema.index({ publishedAt: -1 });

module.exports = mongoose.model("Story", storySchema);

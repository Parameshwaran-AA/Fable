require("dotenv").config();
const mongoose = require("mongoose");
const User = require("../src/models/User");
const Story = require("../src/models/Story");

const seed = async () => {
  await mongoose.connect(process.env.MONGO_URI || "mongodb://localhost:27017/fable");
  console.log("Connected to MongoDB");

  // Clear existing data
  await User.deleteMany({});
  await Story.deleteMany({});

  // Create users
  const alice = await User.create({
    username: "alice_writes",
    email: "alice@example.com",
    password: "password123",
    displayName: "Alice Thornton",
    bio: "Fantasy and sci-fi author. Words are my world.",
    role: "author",
  });

  const bob = await User.create({
    username: "bob_reads",
    email: "bob@example.com",
    password: "password123",
    displayName: "Bob Carter",
    bio: "Avid reader of all genres.",
    role: "reader",
  });

  // Alice follows bob and vice versa
  alice.following.push(bob._id);
  alice.followingCount = 1;
  bob.followers.push(alice._id);
  bob.followersCount = 1;
  await alice.save();
  await bob.save();

  // Create a story
  const story = await Story.create({
    title: "The Last Ember",
    synopsis: "In a world where magic is dying, one girl holds the final flame.",
    author: alice._id,
    genre: "Fantasy",
    tags: ["magic", "adventure", "chosen-one"],
    status: "ongoing",
    publishedAt: new Date(),
    chapters: [
      {
        title: "The Dying Light",
        content: "The fires that once lit the great halls of Vaelthor had dimmed to nothing more than fading embers...",
        order: 1,
        wordCount: 12,
        readTime: 1,
      },
      {
        title: "Sparks in the Dark",
        content: "Lyra pressed her palm against the cold stone altar, feeling nothing but the chill of abandonment...",
        order: 2,
        wordCount: 11,
        readTime: 1,
      },
    ],
    likesCount: 42,
    viewsCount: 850,
    isFeatured: true,
  });

  await User.findByIdAndUpdate(alice._id, { storiesCount: 1 });

  console.log("✅ Seed complete");
  console.log(`   👤 Users: alice_writes (author), bob_reads (reader)`);
  console.log(`   📖 Story: "${story.title}" (slug: ${story.slug})`);
  console.log(`   🔑 Password for all accounts: password123`);

  await mongoose.disconnect();
  process.exit(0);
};

seed().catch((err) => {
  console.error("Seed error:", err);
  process.exit(1);
});

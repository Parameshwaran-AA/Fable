const { Client } = require("@elastic/elasticsearch");

let client;

const connectElastic = async () => {
  client = new Client({ node: process.env.ELASTICSEARCH_URL || "http://localhost:9200" });

  try {
    await client.ping();
    console.log("✅ Elasticsearch connected");
    await setupIndices();
  } catch (err) {
    console.error("❌ Elasticsearch connection error:", err.message);
  }
};

// Create indices with mappings if they don't exist
const setupIndices = async () => {
  const indices = [
    {
      index: "stories",
      mappings: {
        properties: {
          title: { type: "text", analyzer: "english" },
          synopsis: { type: "text", analyzer: "english" },
          content: { type: "text", analyzer: "english" },
          genre: { type: "keyword" },
          tags: { type: "keyword" },
          author: { type: "keyword" },
          authorName: { type: "text" },
          publishedAt: { type: "date" },
          likesCount: { type: "integer" },
          viewsCount: { type: "integer" },
          status: { type: "keyword" },
        },
      },
    },
    {
      index: "users",
      mappings: {
        properties: {
          username: { type: "text" },
          bio: { type: "text" },
          displayName: { type: "text" },
        },
      },
    },
  ];

  for (const { index, mappings } of indices) {
    const exists = await client.indices.exists({ index });
    if (!exists) {
      await client.indices.create({ index, mappings });
      console.log(`📂 Elasticsearch index '${index}' created`);
    }
  }
};

const getElastic = () => client;

module.exports = connectElastic;
module.exports.getElastic = getElastic;

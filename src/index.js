require("dotenv").config();
const { createServer } = require("http");
const { ApolloServer } = require("apollo-server-express");
const express = require("express");
const { useServer } = require("graphql-ws/lib/use/ws");
const { WebSocketServer } = require("ws");
const { makeExecutableSchema } = require("@graphql-tools/schema");
const helmet = require("helmet");
const cors = require("cors");
const compression = require("compression");
const morgan = require("morgan");
const rateLimit = require("express-rate-limit");

const connectDB = require("./config/database");
const connectRedis = require("./config/redis");
const connectElastic = require("./config/elasticsearch");
const initFirebase = require("./config/firebase");
const typeDefs = require("./graphql/typeDefs");
const resolvers = require("./resolvers");
const { authMiddleware } = require("./middleware/auth");

const PORT = process.env.PORT || 4000;

async function startServer() {
  // Connect to services
  await connectDB();
  await connectRedis();
  await connectElastic();
  initFirebase();

  const app = express();
  const httpServer = createServer(app);

  // Security & utility middleware
  app.use(helmet({ contentSecurityPolicy: false }));
  app.use(cors({ origin: process.env.CLIENT_URL || "*", credentials: true }));
  app.use(compression());
  app.use(morgan("dev"));
  app.use(express.json({ limit: "10mb" }));

  // Rate limiting
  const limiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 200 });
  app.use("/graphql", limiter);

  // Health check
  app.get("/health", (req, res) =>
    res.json({ status: "ok", timestamp: new Date().toISOString() })
  );

  // Build schema
  const schema = makeExecutableSchema({ typeDefs, resolvers });

  // WebSocket server for subscriptions
  const wsServer = new WebSocketServer({ server: httpServer, path: "/graphql" });
  const serverCleanup = useServer(
    {
      schema,
      context: async (ctx) => {
        const token = ctx.connectionParams?.authorization || "";
        const user = await authMiddleware(token);
        return { user };
      },
    },
    wsServer
  );

  // Apollo Server
  const apolloServer = new ApolloServer({
    schema,
    context: async ({ req }) => {
      const token = req.headers.authorization || "";
      const user = await authMiddleware(token);
      return { req, user };
    },
    plugins: [
      {
        async serverWillStart() {
          return {
            async drainServer() {
              await serverCleanup.dispose();
            },
          };
        },
      },
    ],
    introspection: process.env.NODE_ENV !== "production",
    formatError: (err) => {
      console.error("GraphQL Error:", err);
      return { message: err.message, code: err.extensions?.code };
    },
  });

  await apolloServer.start();
  apolloServer.applyMiddleware({ app, path: "/graphql", cors: false });

  httpServer.listen(PORT, () => {
    console.log(`🚀 Fable server running at http://localhost:${PORT}/graphql`);
    console.log(`📡 WebSocket subscriptions ready at ws://localhost:${PORT}/graphql`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});

# 📖 Fable — Social Storytelling Platform

A full-stack social platform for authors and readers built with Node.js, MongoDB, Redis, Elasticsearch, Docker, Firebase, and GraphQL.

---

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────────┐
│                      Fable Backend                      │
│                                                         │
│  Express + Apollo GraphQL Server (Port 4000)            │
│  ├── REST   → /health                                   │
│  ├── GraphQL → /graphql (queries & mutations)           │
│  └── WS     → ws://localhost:4000/graphql (subscriptions│
│                                                         │
│  Services                                               │
│  ├── MongoDB   → stories, users, comments, notifs       │
│  ├── Redis     → caching (feeds, profiles, stories)     │
│  ├── Elasticsearch → full-text search with fuzzy match  │
│  └── Firebase  → push notifications + real-time topics  │
└─────────────────────────────────────────────────────────┘
```

---

## 🚀 Getting Started

### 1. Clone & configure

```bash
cp .env.example .env
# Fill in your Firebase credentials in .env
```

### 2. Start with Docker

```bash
docker-compose up -d
```

This starts:
- **app** on `localhost:4000`
- **MongoDB** on `localhost:27017`
- **Redis** on `localhost:6379`
- **Elasticsearch** on `localhost:9200`
- **Kibana** on `localhost:5601`

### 3. Seed sample data

```bash
npm run seed
```

### 4. Open GraphQL Playground

Visit `http://localhost:4000/graphql`

---

## 📡 GraphQL API

### Auth
```graphql
mutation {
  register(username: "johndoe", email: "john@example.com", password: "secret123", displayName: "John Doe") {
    token
    user { id username }
  }
}

mutation {
  login(email: "alice@example.com", password: "password123") {
    token
    user { id username role }
  }
}
```

### Stories
```graphql
query {
  trendingStories {
    id title slug genre likesCount viewsCount
    author { username displayName }
  }
}

query {
  story(slug: "the-last-ember-...") {
    title synopsis
    chapters { title content readTime }
    author { username }
  }
}
```

### Search (Elasticsearch)
```graphql
query {
  search(query: "dragon magic adventure", type: "stories") {
    totalStories
    stories { title genre author { username } }
  }
}
```

### Real-time Subscriptions
```graphql
subscription {
  newComment(storyId: "STORY_ID") {
    content
    author { username }
  }
}

subscription {
  newNotification {
    type message
    sender { username }
  }
}
```

---

## 🔧 Tech Stack

| Layer | Technology |
|---|---|
| Runtime | Node.js 18 |
| Framework | Express.js |
| API | GraphQL (Apollo Server 3) |
| Real-time | GraphQL Subscriptions + WebSockets |
| Database | MongoDB + Mongoose |
| Cache | Redis (ioredis) |
| Search | Elasticsearch 8 |
| Push Notifications | Firebase Admin SDK |
| Auth | JWT |
| Containers | Docker + Docker Compose |

---

## 📁 Project Structure

```
fable/
├── docker/
│   └── Dockerfile
├── scripts/
│   └── seed.js
├── src/
│   ├── config/
│   │   ├── database.js       # MongoDB connection
│   │   ├── redis.js          # Redis + cache helpers
│   │   ├── elasticsearch.js  # ES client + index setup
│   │   └── firebase.js       # Firebase Admin + notifications
│   ├── graphql/
│   │   └── typeDefs.js       # Full GraphQL schema
│   ├── middleware/
│   │   └── auth.js           # JWT auth middleware
│   ├── models/
│   │   ├── User.js
│   │   ├── Story.js
│   │   ├── Comment.js
│   │   └── Notification.js
│   ├── resolvers/
│   │   ├── index.js
│   │   ├── authResolver.js
│   │   ├── storyResolver.js
│   │   ├── commentResolver.js
│   │   ├── userResolver.js
│   │   ├── notificationResolver.js
│   │   └── searchResolver.js
│   └── index.js              # Server entry point
├── .env.example
├── .gitignore
├── docker-compose.yml
└── package.json
```

const { gql } = require("apollo-server-express");

const typeDefs = gql`
  scalar Date

  # ─── Enums ────────────────────────────────────────────────────────────────

  enum StoryStatus { draft ongoing completed hiatus }
  enum Genre {
    Fantasy SciFi Romance Mystery Thriller Horror Adventure Drama Comedy Historical Other
  }
  enum MaturityRating { everyone teen mature }
  enum NotificationType { like comment follow reply new_chapter mention }

  # ─── User ─────────────────────────────────────────────────────────────────

  type User {
    id: ID!
    username: String!
    email: String!
    displayName: String
    bio: String
    avatarUrl: String
    coverUrl: String
    role: String!
    isVerified: Boolean!
    followersCount: Int!
    followingCount: Int!
    storiesCount: Int!
    totalLikesReceived: Int!
    isFollowedByMe: Boolean
    stories: [Story]
    createdAt: Date!
  }

  type AuthPayload {
    token: String!
    user: User!
  }

  # ─── Story ────────────────────────────────────────────────────────────────

  type Chapter {
    id: ID!
    title: String!
    content: String!
    order: Int!
    wordCount: Int!
    readTime: Int!
    createdAt: Date!
    updatedAt: Date!
  }

  type Story {
    id: ID!
    title: String!
    slug: String!
    synopsis: String
    coverUrl: String
    author: User!
    genre: String!
    tags: [String]
    chapters: [Chapter]
    chapterCount: Int!
    status: StoryStatus!
    likesCount: Int!
    viewsCount: Int!
    commentsCount: Int!
    bookmarksCount: Int!
    totalWordCount: Int!
    isLikedByMe: Boolean
    isBookmarkedByMe: Boolean
    maturityRating: MaturityRating!
    language: String!
    isFeatured: Boolean!
    publishedAt: Date
    createdAt: Date!
    updatedAt: Date!
  }

  # ─── Comment ──────────────────────────────────────────────────────────────

  type Comment {
    id: ID!
    content: String!
    author: User!
    story: Story!
    parentComment: Comment
    replies: [Comment]
    likesCount: Int!
    isLikedByMe: Boolean
    isEdited: Boolean!
    createdAt: Date!
  }

  # ─── Notification ─────────────────────────────────────────────────────────

  type Notification {
    id: ID!
    recipient: User!
    sender: User
    type: NotificationType!
    story: Story
    comment: Comment
    message: String
    isRead: Boolean!
    createdAt: Date!
  }

  # ─── Search ───────────────────────────────────────────────────────────────

  type SearchResult {
    stories: [Story]
    users: [User]
    totalStories: Int!
    totalUsers: Int!
  }

  # ─── Feed & Pagination ────────────────────────────────────────────────────

  type StoryFeed {
    stories: [Story]!
    hasMore: Boolean!
    total: Int!
  }

  # ─── Queries ──────────────────────────────────────────────────────────────

  type Query {
    # Auth
    me: User

    # Users
    user(username: String!): User
    searchUsers(query: String!, limit: Int): [User]

    # Stories
    story(slug: String!): Story
    stories(
      genre: String
      status: StoryStatus
      tags: [String]
      authorId: ID
      page: Int
      limit: Int
      sortBy: String
    ): StoryFeed!
    featuredStories: [Story]!
    trendingStories: [Story]!
    myStories: [Story]!
    bookmarkedStories: [Story]!
    feed: StoryFeed!

    # Comments
    storyComments(storyId: ID!, page: Int, limit: Int): [Comment]!

    # Notifications
    myNotifications(page: Int, limit: Int): [Notification]!
    unreadNotificationsCount: Int!

    # Search (Elasticsearch)
    search(query: String!, type: String, page: Int, limit: Int): SearchResult!
  }

  # ─── Mutations ────────────────────────────────────────────────────────────

  type Mutation {
    # Auth
    register(username: String!, email: String!, password: String!, displayName: String): AuthPayload!
    login(email: String!, password: String!): AuthPayload!
    updateProfile(displayName: String, bio: String, avatarUrl: String, coverUrl: String): User!
    updateFcmToken(token: String!): Boolean!

    # Stories
    createStory(
      title: String!
      synopsis: String
      genre: String!
      tags: [String]
      coverUrl: String
      maturityRating: MaturityRating
      language: String
    ): Story!
    updateStory(id: ID!, title: String, synopsis: String, genre: String, tags: [String], coverUrl: String, status: StoryStatus): Story!
    deleteStory(id: ID!): Boolean!
    publishStory(id: ID!): Story!

    # Chapters
    addChapter(storyId: ID!, title: String!, content: String!, order: Int): Chapter!
    updateChapter(storyId: ID!, chapterId: ID!, title: String, content: String, order: Int): Chapter!
    deleteChapter(storyId: ID!, chapterId: ID!): Boolean!

    # Social
    likeStory(storyId: ID!): Story!
    bookmarkStory(storyId: ID!): Story!
    followUser(userId: ID!): User!
    unfollowUser(userId: ID!): User!

    # Comments
    addComment(storyId: ID!, content: String!, chapterId: ID, parentCommentId: ID): Comment!
    updateComment(commentId: ID!, content: String!): Comment!
    deleteComment(commentId: ID!): Boolean!
    likeComment(commentId: ID!): Comment!

    # Notifications
    markNotificationRead(notificationId: ID!): Notification!
    markAllNotificationsRead: Boolean!
  }

  # ─── Subscriptions ────────────────────────────────────────────────────────

  type Subscription {
    storyLiked(storyId: ID!): Story!
    newComment(storyId: ID!): Comment!
    newNotification: Notification!
    userFollowed(userId: ID!): User!
    newChapterPublished(authorId: ID!): Story!
  }
`;

module.exports = typeDefs;

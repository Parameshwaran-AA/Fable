const { mergeResolvers } = require("@graphql-tools/merge");
const { GraphQLDate } = require("graphql-scalars");

const authResolvers = require("./authResolver");
const storyResolvers = require("./storyResolver");
const commentResolvers = require("./commentResolver");
const userResolvers = require("./userResolver");
const notificationResolvers = require("./notificationResolver");
const searchResolvers = require("./searchResolver");

const scalarResolvers = {
  Date: GraphQLDate,
};

const resolvers = mergeResolvers([
  scalarResolvers,
  authResolvers,
  storyResolvers,
  commentResolvers,
  userResolvers,
  notificationResolvers,
  searchResolvers,
]);

module.exports = resolvers;

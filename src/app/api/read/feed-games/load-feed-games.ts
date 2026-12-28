import { readFor } from "@/lib/graphql/read-for";
import { FeedGamesDocument, type FeedGamesQueryVariables } from "./feed-games.generated";

export const loadFeedGames = (variables: FeedGamesQueryVariables) =>
  readFor(
    "person",
    FeedGamesDocument,
    variables,
    ({ followingActivityFeed }) => followingActivityFeed,
  );

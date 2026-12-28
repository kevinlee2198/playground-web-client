import { readFor } from "@/lib/graphql/read-for";
import { FeedGamesDocument, type FeedGamesQueryVariables } from "./feed-games.generated";

export function loadFeedGames(variables: FeedGamesQueryVariables) {
  return readFor(
    "person",
    FeedGamesDocument,
    variables,
    ({ followingActivityFeed }) => followingActivityFeed,
  );
}

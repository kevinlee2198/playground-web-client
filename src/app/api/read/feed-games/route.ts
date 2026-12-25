import { readFor, readRoute } from "@/lib/graphql/read-for";
import { FeedGamesDocument, type FeedGamesQueryVariables } from "./feed-games.generated";

export const GET = readRoute((variables: FeedGamesQueryVariables) =>
  readFor(
    "person",
    FeedGamesDocument,
    variables,
    ({ followingActivityFeed }) => followingActivityFeed,
  ),
);

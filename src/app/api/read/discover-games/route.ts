import { readFor, readRoute } from "@/lib/graphql/read-for";
import { MoreDiscoverGamesDocument, type MoreDiscoverGamesQueryVariables } from "./discover-games.generated";

export const GET = readRoute((variables: MoreDiscoverGamesQueryVariables) =>
  readFor("anyone", MoreDiscoverGamesDocument, variables, ({ games }) => games),
);

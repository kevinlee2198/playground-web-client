import { readFor, readRoute } from "@/lib/graphql/read-for";
import { MoreMyGamesDocument, type MoreMyGamesQueryVariables } from "./my-games.generated";

export const GET = readRoute((variables: MoreMyGamesQueryVariables) =>
  readFor("person", MoreMyGamesDocument, variables, ({ games }) => games),
);

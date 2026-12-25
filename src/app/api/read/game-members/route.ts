import { readFor, readRoute } from "@/lib/graphql/read-for";
import { GameMembersDocument, type GameMembersQueryVariables } from "./game-members.generated";

export const GET = readRoute((variables: GameMembersQueryVariables) =>
  readFor("person", GameMembersDocument, variables, ({ game }) => game?.members),
);

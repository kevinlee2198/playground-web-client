import { readFor, readRoute } from "@/lib/graphql/read-for";
import { GameMembersDocument, type GameMembersQueryVariables } from "@/features/game-page/reads/game-members.generated";

export const GET = readRoute((variables: GameMembersQueryVariables) =>
  readFor("person", GameMembersDocument, variables, ({ game }) => game?.members),
);

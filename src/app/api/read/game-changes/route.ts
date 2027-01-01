import { readFor, readRoute } from "@/lib/graphql/read-for";
import { GameChangesDocument, type GameChangesQueryVariables } from "@/features/game-page/reads/game-changes.generated";

export const GET = readRoute((variables: GameChangesQueryVariables) =>
  readFor("person", GameChangesDocument, variables, ({ game }) => game?.changes),
);

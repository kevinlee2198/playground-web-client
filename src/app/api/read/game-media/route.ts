import { readFor, readRoute } from "@/lib/graphql/read-for";
import { MoreGameMediaDocument, type MoreGameMediaQueryVariables } from "@/features/game-page/reads/game-media.generated";

export const GET = readRoute((variables: MoreGameMediaQueryVariables) =>
  readFor("anyone", MoreGameMediaDocument, variables, ({ game }) => game?.media),
);

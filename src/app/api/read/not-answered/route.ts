import { readFor, readRoute } from "@/lib/graphql/read-for";
import { NotAnsweredDocument, type NotAnsweredQueryVariables } from "@/features/game-page/reads/not-answered.generated";

export const GET = readRoute((variables: NotAnsweredQueryVariables) =>
  readFor("person", NotAnsweredDocument, variables, ({ game }) => game?.answers.notAnswered),
);

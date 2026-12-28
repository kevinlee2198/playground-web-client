import { answerGraphQL, type FetchHandler } from "./graphql-mock";
import { mockMeResponse } from "./mock-data/me";

const defaultResponses: Record<string, unknown> = {
  me: mockMeResponse(),
};

const answerDefaultGraphQL = answerGraphQL(({ field }) => {
  if (field && field in defaultResponses) return defaultResponses[field];
  return { data: {} };
});

export const defaultFetchHandler: FetchHandler = async (request) =>
  (await answerDefaultGraphQL(request)) ?? "continue";

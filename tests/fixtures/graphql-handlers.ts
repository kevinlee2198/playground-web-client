import { answerGraphQL, type FetchHandler } from "./graphql-mock";
import { mockMeResponse } from "./mock-data/me";
import { mockUserResponse } from "./mock-data/user";

const defaultResponses: Record<string, unknown> = {
  me: mockMeResponse(),
  user: mockUserResponse(),
};

const answerDefaultGraphQL = answerGraphQL(({ field }) => {
  if (field && field in defaultResponses) return defaultResponses[field];
  return { data: {} };
});

export const defaultFetchHandler: FetchHandler = async (request) =>
  (await answerDefaultGraphQL(request)) ?? "continue";

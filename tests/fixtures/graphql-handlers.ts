import { answerGraphQL, type FetchHandler } from "./graphql-mock";
import { mockMeResponse } from "./mock-data/me";
import { mockChatRoomsResponse, mockSendChatMessageResponse } from "./mock-data/chat";
import { mockSearchUsersResponse } from "./mock-data/search";
import { mockUserResponse } from "./mock-data/user";

const defaultResponses: Record<string, unknown> = {
  me: mockMeResponse(),
  chatRooms: mockChatRoomsResponse(),
  searchUsers: mockSearchUsersResponse(),
  user: mockUserResponse(),
};

const answerDefaultGraphQL = answerGraphQL(({ field, query }) => {
  if (field === "sendChatMessage") return mockSendChatMessageResponse(query);
  if (field && field in defaultResponses) return defaultResponses[field];
  return { data: {} };
});

export const defaultFetchHandler: FetchHandler = async (request) =>
  (await answerDefaultGraphQL(request)) ?? "continue";

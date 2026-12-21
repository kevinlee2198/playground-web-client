import { answerGraphQL, type FetchHandler } from "./graphql-mock";
import { mockMeResponse } from "./mock-data/me";
import {
  mockGamesListResponse,
  mockGameDetailResponse,
  mockBasketballStatsResponse,
} from "./mock-data/games";
import { mockFeedResponse } from "./mock-data/feed";
import { mockChatRoomsResponse, mockSendChatMessageResponse } from "./mock-data/chat";
import { mockSearchUsersResponse } from "./mock-data/search";
import { mockEmptyBlockedResponse } from "./mock-data/blocked-users";
import { mockUserResponse } from "./mock-data/user";
import { mockEmptyFollowRequestsResponse } from "./mock-data/follow-requests";

const EMPTY_STAT_FIELDS = [
  "pickleballStats",
  "tennisStats",
  "volleyballStats",
  "footballOffensiveStats",
  "footballDefensiveStats",
  "footballSpecialTeamsStats",
  "baseballBattingStats",
  "baseballPitchingStats",
  "baseballFieldingStats",
] as const;

const emptyStatResponses = Object.fromEntries(
  EMPTY_STAT_FIELDS.map((field) => [field, { data: { [field]: [] } }]),
);

const defaultResponses: Record<string, unknown> = {
  me: mockMeResponse(),
  games: mockGamesListResponse(),
  game: mockGameDetailResponse(),
  followingActivityFeed: mockFeedResponse(),
  chatRooms: mockChatRoomsResponse(),
  searchUsers: mockSearchUsersResponse(),
  user: mockUserResponse(),
  blockedUsers: mockEmptyBlockedResponse(),
  followRequests: mockEmptyFollowRequestsResponse(),
  basketballStats: mockBasketballStatsResponse(),
  ...emptyStatResponses,
};

const answerDefaultGraphQL = answerGraphQL(({ field, query }) => {
  if (field === "sendChatMessage") return mockSendChatMessageResponse(query);
  if (field && field in defaultResponses) return defaultResponses[field];
  return { data: {} };
});

export const defaultFetchHandler: FetchHandler = async (request) =>
  (await answerDefaultGraphQL(request)) ?? "continue";

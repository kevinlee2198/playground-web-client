import { buildConnection, emptyConnection } from "./connection";
import { mockGame, type MockGame } from "./games";

export function mockFeedResponse(games?: MockGame[]) {
  const nodes = (games ?? [mockGame()]).map((game) => ({
    ...game,
    viewerFollowingUsers: { nodes: [] },
  }));
  return {
    data: {
      followingActivityFeed: buildConnection(nodes),
    },
  };
}

export function mockEmptyFeedResponse() {
  return { data: { followingActivityFeed: emptyConnection() } };
}

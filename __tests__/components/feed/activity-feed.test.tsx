import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import messages from "../../../messages/en.json";
import { stubIntersectionObserver } from "../../helpers/intersection-observer";
import { basketballGameCard } from "../../helpers/basketball-game-card";

const { gameCard, mockLoadFeedGames, pullToRefresh } = vi.hoisted(() => ({
  gameCard: vi.fn(() => null),
  mockLoadFeedGames: vi.fn(),
  pullToRefresh: { onRefresh: null as null | (() => Promise<void>) },
}));

vi.mock("@/app/[locale]/feed/actions", () => ({ loadFeedGames: mockLoadFeedGames }));
vi.mock("@/components/game/game-card", () => ({ GameCard: gameCard }));
vi.mock("@/components/playground/pull-to-refresh", () => ({
  PullToRefresh: ({
    children,
    onRefresh,
  }: {
    children: React.ReactNode;
    onRefresh: () => Promise<void>;
  }) => {
    pullToRefresh.onRefresh = onRefresh;
    return children;
  },
}));

import { ActivityFeed } from "@/components/feed/activity-feed";

const pageInfo = { hasNextPage: true, endCursor: "c-1" };

const edge = { distance: null, node: basketballGameCard() };

function renderFeed(initialEdges = [edge]) {
  return render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <ActivityFeed initialEdges={initialEdges} initialPageInfo={pageInfo} />
    </NextIntlClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

describe("ActivityFeed", () => {
  it("says it is loading more games in a status that was there, empty, before the next page started loading, and empties it after", async () => {
    const nextPage = Promise.withResolvers<unknown>();
    mockLoadFeedGames.mockReturnValue(nextPage.promise);
    const { intersect } = stubIntersectionObserver();
    renderFeed();
    const status = screen.getByRole("status");
    expect(status).toBeEmptyDOMElement();

    await intersect();

    await waitFor(() => expect(status).toHaveTextContent("Loading more games…"));
    expect(screen.getByRole("status")).toBe(status);

    await act(async () =>
      nextPage.resolve({ edges: [], pageInfo: { ...pageInfo, endCursor: "c-2" } }),
    );

    await waitFor(() => expect(status).toBeEmptyDOMElement());
  });

  it("does not say it is loading more games while the feed refreshes", async () => {
    const firstPage = Promise.withResolvers<unknown>();
    mockLoadFeedGames.mockReturnValue(firstPage.promise);
    stubIntersectionObserver();
    renderFeed();
    const status = screen.getByRole("status");

    act(() => void pullToRefresh.onRefresh?.());

    await waitFor(() => expect(mockLoadFeedGames).toHaveBeenCalledWith(10));
    expect(status).toBeEmptyDOMElement();
    await act(async () => firstPage.resolve({ edges: [edge], pageInfo }));
  });

  it("shows who you follow on its cards", () => {
    stubIntersectionObserver();
    renderFeed();

    expect(gameCard).toHaveBeenCalledWith(
      expect.objectContaining({ game: edge.node, showFollowing: true }),
      undefined,
    );
  });

  it.each([
    [[], true],
    [[{ id: "7", username: "ann", displayName: "Ann", profilePicture: null }], false],
  ])("with %j as the people you follow in a game, says that you played: %s", (nodes, viewerPlayed) => {
    stubIntersectionObserver();
    const game = basketballGameCard({ viewerFollowingUsers: { nodes } });
    renderFeed([{ distance: null, node: game }]);

    expect(gameCard).toHaveBeenCalledWith(expect.objectContaining({ game, viewerPlayed }), undefined);
  });
});

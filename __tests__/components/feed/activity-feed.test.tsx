import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import messages from "../../../messages/en.json";
import { stubIntersectionObserver } from "../../helpers/intersection-observer";
import { basketballGameCard } from "../../helpers/basketball-game-card";

const { gameCard, mockLoadFeedGames } = vi.hoisted(() => ({
  gameCard: vi.fn(() => null),
  mockLoadFeedGames: vi.fn(),
}));

vi.mock("@/app/[locale]/feed/actions", () => ({ loadFeedGames: mockLoadFeedGames }));
vi.mock("@/components/game/game-card", () => ({ GameCard: gameCard }));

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

    await waitFor(() => expect(status).toHaveTextContent("Loading…"));
    expect(screen.getByRole("status")).toBe(status);

    await act(async () =>
      nextPage.resolve({ edges: [], pageInfo: { ...pageInfo, endCursor: "c-2" } }),
    );

    await waitFor(() => expect(status).toBeEmptyDOMElement());
  });

  it.each([
    ["answers with a failure", () => mockLoadFeedGames.mockResolvedValueOnce(null)],
    ["is lost", () => mockLoadFeedGames.mockRejectedValueOnce(new Error("offline"))],
  ])("offers a retry below what is loaded when the next page %s, and loads that page again", async (_case, fail) => {
    fail();
    const later = basketballGameCard({ id: "later" });
    mockLoadFeedGames.mockResolvedValueOnce({
      edges: [{ distance: null, node: later }],
      pageInfo: { hasNextPage: false, endCursor: null },
    });
    const { intersect, intersectIfObserved } = stubIntersectionObserver();
    const { container } = renderFeed();
    const shownCards = () => [...container.querySelectorAll("[id^=game-card-]")].map(({ id }) => id);

    await intersect();

    const retry = await screen.findByRole("button", { name: "Try again" });
    expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong");
    expect(shownCards()).toEqual([`game-card-${edge.node.id}`]);
    await waitFor(() => expect(screen.getByRole("status")).toBeEmptyDOMElement());
    intersectIfObserved();
    expect(mockLoadFeedGames).toHaveBeenCalledTimes(1);

    retry.focus();
    fireEvent.click(retry);

    await waitFor(() =>
      expect(shownCards()).toEqual([`game-card-${edge.node.id}`, "game-card-later"]),
    );
    expect(mockLoadFeedGames.mock.calls).toEqual([
      [10, "c-1"],
      [10, "c-1"],
    ]);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
    expect(container.querySelector(`#game-card-${edge.node.id}`)).toHaveFocus();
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

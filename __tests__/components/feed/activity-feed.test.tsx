import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { GameListFragment } from "@/graphql/game-list.generated";
import type { ReadResult } from "@/lib/graphql/read-for";
import messages from "../../../messages/en.json";
import { stubIntersectionObserver } from "../../helpers/intersection-observer";
import { basketballGameCard } from "../../helpers/basketball-game-card";

type Answer = ReadResult<GameListFragment>;

const { gameCard, readFeedGames } = vi.hoisted(() => ({
  gameCard: vi.fn(() => null),
  readFeedGames: vi.fn<() => Promise<Answer>>(),
}));

vi.mock("@/app/api/read/feed-games/read-feed-games", () => ({ readFeedGames }));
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
  it("asks for the same page again after a failure and adds it", async () => {
    const retried = Promise.withResolvers<Answer>();
    readFeedGames.mockResolvedValueOnce({ kind: "failed" }).mockReturnValueOnce(retried.promise);
    const { intersect } = stubIntersectionObserver();
    const { container } = renderFeed();
    const shownCards = () => [...container.querySelectorAll("[id^=game-card-]")].map(({ id }) => id);

    await intersect();

    const retry = await screen.findByRole("button", { name: "Try again" });
    expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong");
    expect(shownCards()).toEqual([`game-card-${edge.node.id}`]);

    retry.focus();
    fireEvent.click(retry);

    await waitFor(() => expect(retry).toHaveAttribute("aria-busy", "true"));
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
    expect(screen.queryByText("You're all caught up!")).not.toBeInTheDocument();

    await act(async () =>
      retried.resolve({
        kind: "loaded",
        data: {
          edges: [{ distance: null, node: basketballGameCard({ id: "later" }) }],
          pageInfo: { hasNextPage: false, endCursor: null },
        },
      }),
    );

    expect(shownCards()).toEqual([`game-card-${edge.node.id}`, "game-card-later"]);
    expect(readFeedGames.mock.calls).toEqual([
      [{ first: 10, after: "c-1" }],
      [{ first: 10, after: "c-1" }],
    ]);
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
    expect(container.querySelector(`#game-card-${edge.node.id}`)).toHaveFocus();
    expect(screen.getByText("You're all caught up!")).toBeInTheDocument();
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

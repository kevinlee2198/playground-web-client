import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import messages from "../../../messages/en.json";
import { stubIntersectionObserver } from "../../helpers/intersection-observer";
import { GameSortField, SortDirection } from "@/graphql/enums.generated";
import type { GameListFragment } from "@/features/game/game-list.generated";
import type { ReadResult } from "@/lib/graphql/read-for";
import { basketballGameCard } from "../../helpers/basketball-game-card";

type Answer = ReadResult<GameListFragment>;

const { gameCard, readMyGames } = vi.hoisted(() => ({
  gameCard: vi.fn(() => null),
  readMyGames: vi.fn<() => Promise<Answer>>(),
}));

vi.mock("@/features/find-games/reads/read-my-games", () => ({ readMyGames }));
vi.mock("@/features/game/game-card", () => ({ GameCard: gameCard }));

import { GameInfiniteList } from "@/features/find-games/game-infinite-list";

const pageInfo = { hasNextPage: true, endCursor: "c-1" };

const sort = { field: GameSortField.START_DATE, direction: SortDirection.ASC };

const edge = { distance: null, node: basketballGameCard() };

function renderList() {
  return render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <GameInfiniteList
        firstPage={{ edges: [edge], pageInfo }}
        filters={{}}
        sort={sort}
      />
    </NextIntlClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

describe("GameInfiniteList", () => {
  it("says it is loading more games in a status that was there, empty, before the next page started loading, and empties it after", async () => {
    const nextPage = Promise.withResolvers<Answer>();
    readMyGames.mockReturnValue(nextPage.promise);
    const { intersect } = stubIntersectionObserver();
    renderList();
    const status = screen.getByRole("status");
    expect(status).toBeEmptyDOMElement();

    await intersect();

    await waitFor(() => expect(status).toHaveTextContent("Loading…"));
    expect(screen.getByRole("status")).toBe(status);

    await act(async () =>
      nextPage.resolve({
        kind: "loaded",
        data: { edges: [], pageInfo: { ...pageInfo, endCursor: "c-2" } },
      }),
    );

    await waitFor(() => expect(status).toBeEmptyDOMElement());
  });

  it("starts loading the next page 100px before the end of the list, and not earlier", async () => {
    readMyGames.mockReturnValue(new Promise(() => {}));
    const { intersect } = stubIntersectionObserver();
    renderList();

    expect(IntersectionObserver).toHaveBeenCalledExactlyOnceWith(expect.any(Function), {
      rootMargin: "100px",
      scrollMargin: "100px",
    });
    expect(readMyGames).not.toHaveBeenCalled();

    await intersect();

    expect(readMyGames).toHaveBeenCalledOnce();
  });

  it("stops watching the end of the list while a page is loading", async () => {
    readMyGames.mockReturnValue(new Promise(() => {}));
    const { intersect, intersectIfObserved } = stubIntersectionObserver();
    renderList();
    await intersect();

    intersectIfObserved();

    expect(readMyGames).toHaveBeenCalledOnce();
  });

  it("does not name who you follow on its cards", () => {
    stubIntersectionObserver();
    renderList();

    expect(gameCard).toHaveBeenCalledWith(
      expect.objectContaining({ game: edge.node }),
      undefined,
    );
    expect(gameCard).not.toHaveBeenCalledWith(
      expect.objectContaining({ showFollowing: true }),
      undefined,
    );
  });
});

import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import messages from "../../../messages/en.json";
import { stubIntersectionObserver } from "../../helpers/intersection-observer";
import { GameSortField, SortDirection } from "@/graphql/enums.generated";
import { basketballGameCard } from "../../helpers/basketball-game-card";

const { gameCard, mockLoadMoreGames } = vi.hoisted(() => ({
  gameCard: vi.fn(() => null),
  mockLoadMoreGames: vi.fn(),
}));

vi.mock("@/app/[locale]/game/actions", () => ({ loadMoreGames: mockLoadMoreGames }));
vi.mock("@/components/game/game-card", () => ({ GameCard: gameCard }));

import { GameInfiniteList } from "@/components/game/game-infinite-list";

const pageInfo = { hasNextPage: true, endCursor: "c-1" };

const sort = { field: GameSortField.START_DATE, direction: SortDirection.ASC };

const edge = { distance: null, node: basketballGameCard() };

function renderList() {
  return render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <GameInfiniteList
        initialEdges={[edge]}
        initialPageInfo={pageInfo}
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
    const nextPage = Promise.withResolvers<unknown>();
    mockLoadMoreGames.mockReturnValue(nextPage.promise);
    const { intersect } = stubIntersectionObserver();
    renderList();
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

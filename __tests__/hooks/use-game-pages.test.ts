import { act, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { GameSortField, SortDirection } from "@/graphql/enums.generated";
import type { GameListFragment } from "@/graphql/game-list.generated";
import type { GameFilterInput } from "@/graphql/inputs.generated";
import { basketballGameCard } from "../helpers/basketball-game-card";

const { loadMoreGames } = vi.hoisted(() => ({
  loadMoreGames: vi.fn<() => Promise<GameListFragment | null>>(),
}));

vi.mock("@/app/[locale]/game/actions", () => ({ loadMoreGames }));

import { useGamePages } from "@/hooks/use-game-pages";

const sort = { field: GameSortField.START_DATE, direction: SortDirection.ASC };

function listOf(id: string, filters: GameFilterInput) {
  return {
    initialEdges: [{ distance: null, node: basketballGameCard({ id }) }],
    initialPageInfo: { hasNextPage: true, endCursor: `after-${id}` },
    filters,
    sort,
  };
}

afterEach(() => {
  vi.resetAllMocks();
});

it("leaves a new list alone when games arrive for the list before it", async () => {
  const late = Promise.withResolvers<GameListFragment | null>();
  loadMoreGames.mockReturnValueOnce(late.promise);
  const { result, rerender } = renderHook(useGamePages, {
    initialProps: listOf("old-1", {}),
  });
  act(() => result.current.loadNextPage());
  rerender(listOf("new-1", { myGames: true }));

  await act(async () =>
    late.resolve({
      edges: [{ distance: null, node: basketballGameCard({ id: "old-2" }) }],
      pageInfo: { hasNextPage: false, endCursor: "after-old-2" },
    }),
  );

  expect(result.current.edges.map(({ node }) => node.id)).toEqual(["new-1"]);
  expect(result.current.hasNextPage).toBe(true);
});

it("loads the next page of a new list while the request of the list before it is still out", async () => {
  const oldAnswer = Promise.withResolvers<GameListFragment | null>();
  const newAnswer = Promise.withResolvers<GameListFragment | null>();
  loadMoreGames
    .mockReturnValueOnce(oldAnswer.promise)
    .mockReturnValueOnce(newAnswer.promise);
  const { result, rerender } = renderHook(useGamePages, {
    initialProps: listOf("old-1", {}),
  });
  act(() => result.current.loadNextPage());
  expect(result.current.isPending).toBe(true);
  const newFilters = { myGames: true };
  rerender(listOf("new-1", newFilters));
  expect(result.current.isPending).toBe(false);

  act(() => result.current.loadNextPage());
  expect(loadMoreGames).toHaveBeenLastCalledWith(newFilters, sort, "after-new-1");
  await act(async () => oldAnswer.resolve(null));
  expect(result.current.isPending).toBe(true);
  expect(result.current.hasError).toBe(false);

  await act(async () =>
    newAnswer.resolve({
      edges: [{ distance: null, node: basketballGameCard({ id: "new-2" }) }],
      pageInfo: { hasNextPage: false, endCursor: "after-new-2" },
    }),
  );
  expect(result.current.edges.map(({ node }) => node.id)).toEqual(["new-1", "new-2"]);
  expect(result.current.isPending).toBe(false);
});

it("adds the next page once when a list comes back while its first request is still out", async () => {
  const first = Promise.withResolvers<GameListFragment | null>();
  const second = Promise.withResolvers<GameListFragment | null>();
  loadMoreGames
    .mockReturnValueOnce(first.promise)
    .mockReturnValueOnce(second.promise);
  const listA = listOf("a-1", {});
  const nextPageOfA: GameListFragment = {
    edges: [{ distance: null, node: basketballGameCard({ id: "a-2" }) }],
    pageInfo: { hasNextPage: false, endCursor: "after-a-2" },
  };
  const { result, rerender } = renderHook(useGamePages, { initialProps: listA });
  act(() => result.current.loadNextPage());
  rerender(listOf("b-1", { myGames: true }));
  rerender(listA);
  act(() => result.current.loadNextPage());

  await act(async () => first.resolve(nextPageOfA));
  await act(async () => second.resolve(nextPageOfA));

  expect(result.current.edges.map(({ node }) => node.id)).toEqual(["a-1", "a-2"]);
});

it("leaves a new list alone when the list before it asks for more too late", async () => {
  loadMoreGames.mockResolvedValueOnce({
    edges: [{ distance: null, node: basketballGameCard({ id: "old-2" }) }],
    pageInfo: { hasNextPage: false, endCursor: "after-old-2" },
  });
  const { result, rerender } = renderHook(useGamePages, {
    initialProps: listOf("old-1", {}),
  });
  const loadOldNextPage = result.current.loadNextPage;
  rerender(listOf("new-1", { myGames: true }));

  await act(async () => loadOldNextPage());

  expect(result.current.edges.map(({ node }) => node.id)).toEqual(["new-1"]);
});

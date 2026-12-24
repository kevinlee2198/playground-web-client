import { act, cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { startTransition, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GameCardFragment } from "@/components/game/game-card.generated";
import { GameSortField, SortDirection } from "@/graphql/enums.generated";
import type { GameFilterInput } from "@/graphql/inputs.generated";
import { basketballGameCard } from "../../helpers/basketball-game-card";
import { stubEndOfListInView } from "../../helpers/intersection-observer";
import { renderWithMessages } from "../../helpers/render-with-messages";

const { mockLoadMoreGames } = vi.hoisted(() => ({ mockLoadMoreGames: vi.fn() }));

vi.mock("@/app/[locale]/game/actions", () => ({ loadMoreGames: mockLoadMoreGames }));
vi.mock("@/components/game/game-card", () => ({
  GameCard: ({ game }: { game: GameCardFragment }) => <a href={`/game/${game.id}`}>Game {game.id}</a>,
}));
vi.mock("@/components/location/location-autocomplete", () => ({
  LocationAutocomplete: () => null,
}));
vi.mock("@/hooks/use-user-location", () => ({
  useUserLocation: () => ({ completed: true }),
}));
vi.mock("@/i18n/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
}));

import { DiscoverFeed } from "@/components/game/discover-feed";
import { GameInfiniteList } from "@/components/game/game-infinite-list";

const sort = { field: GameSortField.START_DATE, direction: SortDirection.ASC };
const nextPage = { hasNextPage: true, endCursor: "c-1" };
const lastPage = { hasNextPage: false, endCursor: "c-2" };

function edgesOf(...ids: string[]) {
  return ids.map((id) => ({ distance: null, node: basketballGameCard({ id }) }));
}

type Edges = ReturnType<typeof edgesOf>;

const lists = {
  GameInfiniteList: (edges: Edges, filters: GameFilterInput) => (
    <GameInfiniteList initialEdges={edges} initialPageInfo={nextPage} filters={filters} sort={sort} />
  ),
  DiscoverFeed: (edges: Edges, filters: GameFilterInput) => (
    <DiscoverFeed
      initialEdges={edges}
      initialPageInfo={nextPage}
      initialFilters={filters}
      statusChoice={null}
      initialSort={sort}
      locationName={null}
      hasLocation={false}
      distanceMiles={25}
    />
  ),
};

async function letTheObserverFire() {
  for (let i = 0; i < 10; i++) {
    await act(() => new Promise((resolve) => setTimeout(resolve, 5)));
  }
}

beforeEach(() => stubEndOfListInView());

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

describe.each(Object.entries(lists))("%s, when the next page fails", (_name, list) => {
  it.each([
    ["has no answer", () => mockLoadMoreGames.mockResolvedValue(null)],
    ["is rejected", () => mockLoadMoreGames.mockRejectedValue(new Error("offline"))],
  ])("asks once and keeps the games when the request %s", async (_case, fail) => {
    fail();
    renderWithMessages(list(edgesOf("1", "2"), {}));

    await letTheObserverFire();

    expect(mockLoadMoreGames).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong");
    expect(screen.getByText("Game 2")).toBeInTheDocument();
  });

  it("asks for the same page again on request, and appends it", async () => {
    mockLoadMoreGames.mockResolvedValueOnce(null);
    renderWithMessages(list(edgesOf("1", "2"), {}));
    const retry = await screen.findByRole("button", { name: "Try again" });
    const answer = Promise.withResolvers<unknown>();
    mockLoadMoreGames.mockReturnValueOnce(answer.promise);

    retry.focus();
    fireEvent.click(retry);

    await waitFor(() => expect(retry).toHaveAttribute("aria-busy", "true"));
    expect(mockLoadMoreGames).toHaveBeenCalledTimes(2);
    expect(mockLoadMoreGames).toHaveBeenLastCalledWith({}, sort, "c-1");

    await act(async () => answer.resolve({ edges: edgesOf("3"), pageInfo: lastPage }));

    expect(await screen.findByText("Game 3")).toBeInTheDocument();
    expect(screen.getByText("Game 1")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
    expect(document.activeElement).toHaveTextContent(/^Game 2$/);
  });

  it("says so again when the page fails again", async () => {
    mockLoadMoreGames.mockResolvedValue(null);
    renderWithMessages(list(edgesOf("1"), {}));

    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    await letTheObserverFire();

    expect(mockLoadMoreGames).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong");
  });

  it("does not hold back a new list while it asks again", async () => {
    mockLoadMoreGames.mockResolvedValueOnce(null);
    const oldList = list(edgesOf("1"), {});
    const newList = list(edgesOf("8"), { myGames: true });
    function Page() {
      const [shown, setShown] = useState(oldList);
      return (
        <>
          <button onClick={() => startTransition(() => setShown(newList))}>Filter</button>
          {shown}
        </>
      );
    }
    renderWithMessages(<Page />);
    const retry = await screen.findByRole("button", { name: "Try again" });
    const answer = Promise.withResolvers<unknown>();
    mockLoadMoreGames.mockReturnValue(answer.promise);
    fireEvent.click(retry);
    await waitFor(() => expect(retry).toHaveAttribute("aria-busy", "true"));
    expect(screen.getByRole("status")).toBeEmptyDOMElement();

    fireEvent.click(screen.getByRole("button", { name: "Filter" }));

    expect(await screen.findByText("Game 8")).toBeInTheDocument();
    expect(screen.queryByText("Game 1")).not.toBeInTheDocument();
    await act(async () => answer.resolve({ edges: [], pageInfo: lastPage }));
  });

  it("forgets the failure and loads on when the filters change", async () => {
    mockLoadMoreGames.mockResolvedValueOnce(null);
    const { rerender } = renderWithMessages(list(edgesOf("1"), {}));
    await screen.findByRole("button", { name: "Try again" });
    mockLoadMoreGames.mockResolvedValueOnce({ edges: edgesOf("9"), pageInfo: lastPage });

    rerender(list(edgesOf("8"), { myGames: true }));

    expect(await screen.findByText("Game 9")).toBeInTheDocument();
    expect(screen.queryByText("Game 1")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
    expect(mockLoadMoreGames).toHaveBeenLastCalledWith({ myGames: true }, sort, "c-1");
  });
});

describe.each(Object.entries(lists))("%s, with the end of the list in view", (_name, list) => {
  function observersCreated() {
    return vi.mocked(IntersectionObserver).mock.calls.length;
  }

  async function changesWhileInView() {
    const status = screen.getByRole("status");
    const statusTexts: (string | null)[] = [];
    const watcher = new MutationObserver(() => statusTexts.push(status.textContent));
    watcher.observe(status, { childList: true, characterData: true, subtree: true });
    const observersBefore = observersCreated();
    const requestsBefore = mockLoadMoreGames.mock.calls.length;

    await letTheObserverFire();
    watcher.disconnect();

    return {
      statusTexts,
      observers: observersCreated() - observersBefore,
      requests: mockLoadMoreGames.mock.calls.length - requestsBefore,
    };
  }

  const nothing = { statusTexts: [], observers: 0, requests: 0 };

  it.each([
    ["the last page", lastPage],
    ["a page without a cursor", { hasNextPage: true, endCursor: null }],
  ])("rests after %s", async (_case, pageInfo) => {
    mockLoadMoreGames.mockResolvedValueOnce({ edges: edgesOf("2"), pageInfo });
    renderWithMessages(list(edgesOf("1"), {}));
    await screen.findByText("Game 2");
    await waitFor(() => expect(screen.getByRole("status")).toBeEmptyDOMElement());

    expect(await changesWhileInView()).toEqual(nothing);
    expect(observersCreated()).toBe(1);
  });

  it("rests after a failed page", async () => {
    mockLoadMoreGames.mockResolvedValueOnce(null);
    renderWithMessages(list(edgesOf("1"), {}));
    await screen.findByRole("button", { name: "Try again" });
    await waitFor(() => expect(screen.getByRole("status")).toBeEmptyDOMElement());

    expect(await changesWhileInView()).toEqual(nothing);
    expect(observersCreated()).toBe(1);
  });

  it("rests while a page is loading", async () => {
    const answer = Promise.withResolvers<unknown>();
    mockLoadMoreGames.mockReturnValueOnce(answer.promise);
    renderWithMessages(list(edgesOf("1"), {}));
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent("Loading…"),
    );

    expect(await changesWhileInView()).toEqual(nothing);
    expect(observersCreated()).toBe(1);
    expect(mockLoadMoreGames).toHaveBeenCalledTimes(1);

    await act(async () => answer.resolve({ edges: [], pageInfo: lastPage }));
  });
});

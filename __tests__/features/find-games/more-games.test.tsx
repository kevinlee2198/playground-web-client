import { act, cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { startTransition, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GameCardFragment } from "@/features/game/game-card.generated";
import { GameSortField, SortDirection } from "@/graphql/enums.generated";
import type { GameListFragment } from "@/features/game/game-list.generated";
import type { GameFilterInput } from "@/graphql/inputs.generated";
import type { ReadResult } from "@/lib/graphql/read-for";
import { basketballGameCard } from "../../helpers/basketball-game-card";
import { stubEndOfListInView } from "../../helpers/intersection-observer";
import { renderWithMessages } from "../../helpers/render-with-messages";

type Answer = ReadResult<GameListFragment>;

const { readMyGames, readDiscoverGames } = vi.hoisted(() => ({
  readMyGames: vi.fn<() => Promise<Answer>>(),
  readDiscoverGames: vi.fn<() => Promise<Answer>>(),
}));

vi.mock("@/features/find-games/reads/read-my-games", () => ({ readMyGames }));
vi.mock("@/features/find-games/reads/read-discover-games", () => ({ readDiscoverGames }));
vi.mock("@/features/game/game-card", () => ({
  GameCard: ({ game }: { game: GameCardFragment }) => <a href={`/game/${game.id}`}>Game {game.id}</a>,
}));
vi.mock("@/components/location/location-autocomplete", () => ({
  LocationAutocomplete: () => null,
}));
vi.mock("@/features/find-games/use-user-location", () => ({
  useUserLocation: () => ({ completed: true }),
}));
vi.mock("@/i18n/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
}));

import { DiscoverFeed } from "@/features/find-games/discover-feed";
import { GameInfiniteList } from "@/features/find-games/game-infinite-list";
import { LatestParamsProvider } from "@/hooks/use-latest-params";

const sort = { field: GameSortField.START_DATE, direction: SortDirection.ASC };
const nextPage = { hasNextPage: true, endCursor: "c-1" };
const lastPage = { hasNextPage: false, endCursor: "c-2" };

function edgesOf(...ids: string[]) {
  return ids.map((id) => ({ distance: null, node: basketballGameCard({ id }) }));
}

type Edges = ReturnType<typeof edgesOf>;

function loaded(edges: Edges, pageInfo: GameListFragment["pageInfo"]): Answer {
  return { kind: "loaded", data: { edges, pageInfo } };
}

const lists = [
  {
    name: "GameInfiniteList",
    readGames: readMyGames,
    closingText: "You've reached the end",
    list: (edges: Edges, filters: GameFilterInput) => (
      <GameInfiniteList
        firstPage={{ edges, pageInfo: nextPage }}
        filters={filters}
        sort={sort}
      />
    ),
  },
  {
    name: "DiscoverFeed",
    readGames: readDiscoverGames,
    closingText: "Try adjusting your filters or create a new game.",
    list: (edges: Edges, filters: GameFilterInput) => (
      <LatestParamsProvider>
        <DiscoverFeed
          firstPage={{ edges, pageInfo: nextPage }}
          initialFilters={filters}
          statusChoice={null}
          initialSort={sort}
          locationName={null}
          hasLocation={false}
          distanceMiles={25}
        />
      </LatestParamsProvider>
    ),
  },
];

async function letTheObserverFire() {
  for (let i = 0; i < 10; i++) {
    await act(() => new Promise((resolve) => setTimeout(resolve, 5)));
  }
}

function endOfListStatus() {
  return screen.getAllByRole("status").at(-1)!;
}

beforeEach(() => stubEndOfListInView());

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

describe.each(lists)("$name, when the next page fails", ({ readGames, list }) => {
  it.each([
    { kind: "failed", text: "Something went wrong" },
    { kind: "signIn", text: "Sign in, then try again." },
  ] as const)("asks once, keeps the games and says why: $kind", async ({ kind, text }) => {
    readGames.mockResolvedValue({ kind });
    renderWithMessages(list(edgesOf("1", "2"), {}));

    await letTheObserverFire();

    expect(readGames).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("alert")).toHaveTextContent(text);
    expect(screen.getByText("Game 2")).toBeInTheDocument();
  });

  it("asks for the same page again on request, and appends it", async () => {
    readGames.mockResolvedValueOnce({ kind: "failed" });
    renderWithMessages(list(edgesOf("1", "2"), {}));
    const retry = await screen.findByRole("button", { name: "Try again" });
    const answer = Promise.withResolvers<Answer>();
    readGames.mockReturnValueOnce(answer.promise);

    retry.focus();
    fireEvent.click(retry);

    await waitFor(() => expect(retry).toHaveAttribute("aria-busy", "true"));
    expect(readGames).toHaveBeenCalledTimes(2);
    expect(readGames).toHaveBeenLastCalledWith({
      input: {},
      sort: [sort],
      after: "c-1",
    });

    await act(async () => answer.resolve(loaded(edgesOf("3"), lastPage)));

    expect(await screen.findByText("Game 3")).toBeInTheDocument();
    expect(screen.getByText("Game 1")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
    expect(document.activeElement).toHaveTextContent(/^Game 2$/);
  });

  it("says so again when the page fails again", async () => {
    readGames.mockResolvedValue({ kind: "failed" });
    renderWithMessages(list(edgesOf("1"), {}));

    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    await letTheObserverFire();

    expect(readGames).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong");
  });

  it("does not hold back a new list while it asks again", async () => {
    readGames.mockResolvedValueOnce({ kind: "failed" });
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
    const answer = Promise.withResolvers<Answer>();
    readGames.mockReturnValue(answer.promise);
    fireEvent.click(retry);
    await waitFor(() => expect(retry).toHaveAttribute("aria-busy", "true"));
    expect(endOfListStatus()).toBeEmptyDOMElement();

    fireEvent.click(screen.getByRole("button", { name: "Filter" }));

    expect(await screen.findByText("Game 8")).toBeInTheDocument();
    expect(screen.queryByText("Game 1")).not.toBeInTheDocument();
    await act(async () => answer.resolve(loaded([], lastPage)));
  });

  it("forgets the failure and loads on when the filters change", async () => {
    readGames.mockResolvedValueOnce({ kind: "failed" });
    const { rerender } = renderWithMessages(list(edgesOf("1"), {}));
    await screen.findByRole("button", { name: "Try again" });
    readGames.mockResolvedValueOnce(loaded(edgesOf("9"), lastPage));

    rerender(list(edgesOf("8"), { myGames: true }));

    expect(await screen.findByText("Game 9")).toBeInTheDocument();
    expect(screen.queryByText("Game 1")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
    expect(readGames).toHaveBeenLastCalledWith({
      input: { myGames: true },
      sort: [sort],
      after: "c-1",
    });
  });
});

describe.each(lists)("$name, with the end of the list in view", ({ readGames, closingText, list }) => {
  function observersCreated() {
    return vi.mocked(IntersectionObserver).mock.calls.length;
  }

  async function changesWhileInView() {
    const status = endOfListStatus();
    const statusTexts: (string | null)[] = [];
    const watcher = new MutationObserver(() => statusTexts.push(status.textContent));
    watcher.observe(status, { childList: true, characterData: true, subtree: true });
    const observersBefore = observersCreated();
    const requestsBefore = readGames.mock.calls.length;

    await letTheObserverFire();
    watcher.disconnect();

    return {
      statusTexts,
      observers: observersCreated() - observersBefore,
      requests: readGames.mock.calls.length - requestsBefore,
    };
  }

  const nothing = { statusTexts: [], observers: 0, requests: 0 };

  it.each([
    ["the last page", lastPage],
    ["a page without a cursor", { hasNextPage: true, endCursor: null }],
  ])("rests after %s", async (_case, pageInfo) => {
    readGames.mockResolvedValueOnce(loaded(edgesOf("2"), pageInfo));
    renderWithMessages(list(edgesOf("1"), {}));
    await screen.findByText("Game 2");
    await waitFor(() => expect(endOfListStatus()).toBeEmptyDOMElement());

    expect(await changesWhileInView()).toEqual(nothing);
    expect(observersCreated()).toBe(1);
  });

  it("rests after a failed page", async () => {
    readGames.mockResolvedValueOnce({ kind: "failed" });
    renderWithMessages(list(edgesOf("1"), {}));
    await screen.findByRole("button", { name: "Try again" });
    await waitFor(() => expect(endOfListStatus()).toBeEmptyDOMElement());

    expect(await changesWhileInView()).toEqual(nothing);
    expect(observersCreated()).toBe(1);
  });

  it("closes the list only after the last page", async () => {
    const answer = Promise.withResolvers<Answer>();
    readGames.mockReturnValueOnce(answer.promise);
    renderWithMessages(list(edgesOf("1"), {}));
    expect(screen.queryByText(closingText)).not.toBeInTheDocument();

    await letTheObserverFire();
    await act(async () => answer.resolve(loaded(edgesOf("2"), lastPage)));

    expect(screen.getByText(closingText)).toBeInTheDocument();
  });

  it("rests while a page is loading", async () => {
    const answer = Promise.withResolvers<Answer>();
    readGames.mockReturnValueOnce(answer.promise);
    renderWithMessages(list(edgesOf("1"), {}));
    await waitFor(() => expect(endOfListStatus()).toHaveTextContent("Loading…"));

    expect(await changesWhileInView()).toEqual(nothing);
    expect(observersCreated()).toBe(1);
    expect(readGames).toHaveBeenCalledTimes(1);

    await act(async () => answer.resolve(loaded([], lastPage)));
  });
});

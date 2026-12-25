import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import messages from "../../../messages/en.json";
import { stubIntersectionObserver } from "../../helpers/intersection-observer";
import { GameSortField, SortDirection } from "@/graphql/enums.generated";
import type { GameListFragment } from "@/graphql/game-list.generated";
import type { StatusChoice } from "@/lib/constants";
import type { ReadResult } from "@/lib/graphql/read-for";
import { basketballGameCard } from "../../helpers/basketball-game-card";

type Answer = ReadResult<GameListFragment>;

const { gameCard, readDiscoverGames } = vi.hoisted(() => ({
  gameCard: vi.fn(() => null),
  readDiscoverGames: vi.fn<() => Promise<Answer>>(),
}));

vi.mock("@/app/api/read/discover-games/read-discover-games", () => ({ readDiscoverGames }));
vi.mock("@/components/game/game-card", () => ({ GameCard: gameCard }));
vi.mock("@/components/location/location-autocomplete", () => ({
  LocationAutocomplete: () => null,
}));
vi.mock("@/hooks/use-user-location", () => ({
  useUserLocation: () => ({ completed: true }),
}));
vi.mock("@/i18n/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  Link: ({ children }: { children: React.ReactNode }) => children,
}));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
}));

import { DiscoverFeed } from "@/components/game/discover-feed";

const pageInfo = { hasNextPage: true, endCursor: "c-1" };

const sort = { field: GameSortField.START_DATE, direction: SortDirection.ASC };

const edge = { distance: null, node: basketballGameCard() };

function renderFeed(
  initialEdges = [edge],
  statusChoice: StatusChoice | null = null,
  showFollowing?: boolean,
) {
  return render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <DiscoverFeed
        initialEdges={initialEdges}
        initialPageInfo={pageInfo}
        initialFilters={{}}
        statusChoice={statusChoice}
        initialSort={sort}
        locationName={null}
        hasLocation={false}
        distanceMiles={25}
        showFollowing={showFollowing}
      />
    </NextIntlClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

describe("DiscoverFeed", () => {
  it("says it is loading more games in a status that was there, empty, before the next page started loading, and empties it after", async () => {
    const nextPage = Promise.withResolvers<Answer>();
    readDiscoverGames.mockReturnValue(nextPage.promise);
    const { intersect } = stubIntersectionObserver();
    renderFeed();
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

  it("names the chosen status in the empty message", () => {
    stubIntersectionObserver();
    renderFeed([], "COMPLETE");

    expect(screen.getByText("No Final games found")).toBeInTheDocument();
  });

  it("offers the statuses to filter by under the names the game cards use", () => {
    stubIntersectionObserver();
    renderFeed();

    const filter = screen.getByRole("group", { name: "Game status filter" });
    expect(
      within(filter).getAllByRole("button").map((button) => button.textContent),
    ).toEqual(["Upcoming", "Live", "Final"]);
  });

  it("names the group of sports to filter by", () => {
    stubIntersectionObserver();
    renderFeed();

    const filter = screen.getByRole("group", { name: "Sport Type" });
    expect(within(filter).getByRole("button", { name: "All Sports" })).toBeInTheDocument();
  });

  it.each([
    [undefined, false],
    [true, true],
  ])("with showFollowing %s, passes %s to its cards", (showFollowing, expected) => {
    stubIntersectionObserver();
    renderFeed([edge], null, showFollowing);

    expect(gameCard).toHaveBeenCalledWith(
      expect.objectContaining({ game: edge.node, showFollowing: expected }),
      undefined,
    );
  });
});

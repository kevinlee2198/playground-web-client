import { cleanup, render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import messages from "../../../messages/en.json";
import { stubIntersectionObserver } from "../../helpers/intersection-observer";
import { GameSortField, SortDirection } from "@/graphql/enums.generated";
import type { GameStatus } from "@/graphql/enums.generated";
import { basketballGameCard } from "../../helpers/basketball-game-card";

const { gameCard } = vi.hoisted(() => ({ gameCard: vi.fn(() => null) }));

vi.mock("@/features/find-games/reads/read-discover-games", () => ({
  readDiscoverGames: vi.fn(),
}));
vi.mock("@/features/game/game-card", () => ({ GameCard: gameCard }));
vi.mock("@/components/location/location-autocomplete", () => ({
  LocationAutocomplete: () => null,
}));
vi.mock("@/features/find-games/use-user-location", () => ({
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

import { DiscoverFeed } from "@/features/find-games/discover-feed";
import { LatestParamsProvider } from "@/hooks/use-latest-params";

const pageInfo = { hasNextPage: true, endCursor: "c-1" };

const sort = { field: GameSortField.START_DATE, direction: SortDirection.ASC };

const edge = { distance: null, node: basketballGameCard() };

function renderFeed(
  edges = [edge],
  statusChoice: GameStatus | null = null,
  showFollowing?: boolean,
) {
  return render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <LatestParamsProvider>
        <DiscoverFeed
          firstPage={{ edges, pageInfo }}
          initialFilters={{}}
          statusChoice={statusChoice}
          initialSort={sort}
          locationName={null}
          hasLocation={false}
          distanceMiles={25}
          showFollowing={showFollowing}
        />
      </LatestParamsProvider>
    </NextIntlClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

describe("DiscoverFeed", () => {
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

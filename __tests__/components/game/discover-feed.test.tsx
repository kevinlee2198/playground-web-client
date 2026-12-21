import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import messages from "../../../messages/en.json";
import { stubIntersectionObserver } from "../../helpers/intersection-observer";
import { GameSortField, SortDirection } from "@/lib/constants";
import type { GameEdgeWithDistance } from "@/lib/types/game";

const { mockLoadMoreGames } = vi.hoisted(() => ({ mockLoadMoreGames: vi.fn() }));

vi.mock("@/app/[locale]/game/actions", () => ({ loadMoreGames: mockLoadMoreGames }));
vi.mock("@/components/game/game-card", () => ({ GameCard: () => null }));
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

const pageInfo = {
  hasPreviousPage: false,
  hasNextPage: true,
  startCursor: "c-1",
  endCursor: "c-1",
};

const sort = { field: GameSortField.START_DATE, direction: SortDirection.ASC };

const edge = { cursor: "c-1", node: { id: "g-1" } } as unknown as GameEdgeWithDistance;

function renderFeed() {
  return render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <DiscoverFeed
        initialEdges={[edge]}
        initialPageInfo={pageInfo}
        initialFilters={{}}
        initialSort={sort}
        locationName={null}
        hasLocation={false}
        distanceMiles={25}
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
    const nextPage = Promise.withResolvers<unknown>();
    mockLoadMoreGames.mockReturnValue(nextPage.promise);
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
});

import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import type { ComponentProps } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const { push, replace, address } = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
  address: { search: new URLSearchParams() },
}));

vi.mock("@/features/find-games/reads/read-discover-games", () => ({
  readDiscoverGames: vi.fn(),
}));
vi.mock(
  "@/components/location/use-location-search",
  () => import("../../helpers/location-search"),
);
vi.mock("@/i18n/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ push, replace }),
  Link: ({ children }: { children: React.ReactNode }) => children,
}));
vi.mock("next/navigation", () => ({ useSearchParams: () => address.search }));

import { DiscoverFeed } from "@/features/find-games/discover-feed";
import { GameSortField, SortDirection } from "@/graphql/enums.generated";
import { LatestParamsProvider } from "@/hooks/use-latest-params";
import { bostonCommon, found, searchAnswers, searchedNear } from "../../helpers/location-search";
import { stubIntersectionObserver } from "../../helpers/intersection-observer";
import { renderWithMessages } from "../../helpers/render-with-messages";

const feed = (search: Partial<ComponentProps<typeof DiscoverFeed>> = {}) => (
  <LatestParamsProvider>
    <DiscoverFeed
      firstPage={{ edges: [], pageInfo: { hasNextPage: false, endCursor: null } }}
      initialFilters={{}}
      statusChoice={null}
      initialSort={{ field: GameSortField.START_DATE, direction: SortDirection.DESC }}
      locationName={null}
      hasLocation={false}
      distanceMiles={25}
      {...search}
    />
  </LatestParamsProvider>
);

const getCurrentPosition = vi.fn<(found: PositionCallback) => void>();

async function browserAsks() {
  await waitFor(() => expect(getCurrentPosition).toHaveBeenCalled());
}

async function answerWithLocation() {
  const [found] = getCurrentPosition.mock.lastCall!;
  await act(async () =>
    found({ coords: { latitude: 30.2672, longitude: -97.7431 } } as GeolocationPosition),
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  address.search = new URLSearchParams();
  stubIntersectionObserver();
  vi.stubGlobal("navigator", {
    ...navigator,
    geolocation: { getCurrentPosition },
    permissions: { query: vi.fn().mockResolvedValue({ state: "prompt" }) },
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

it("keeps the filters chosen while the browser still asks for the location, and the way back, even before their games have loaded", async () => {
  const gamesArrive = Promise.withResolvers<void>();
  push.mockReturnValue(gamesArrive.promise);
  renderWithMessages(feed());
  await browserAsks();

  fireEvent.click(screen.getByRole("button", { name: "Tennis" }));
  fireEvent.click(screen.getByRole("button", { name: "Final" }));
  expect(push).toHaveBeenLastCalledWith("/?sportType=TENNIS&gameStatus=COMPLETE", {
    scroll: false,
  });

  await answerWithLocation();
  expect(push).toHaveBeenLastCalledWith(
    "/?sportType=TENNIS&gameStatus=COMPLETE&lat=30.27&lng=-97.74",
    { scroll: false },
  );
  expect(replace).not.toHaveBeenCalled();
  await act(async () => gamesArrive.resolve());
});

it("shows a choice at once, so a second press takes it back while its games are loading", async () => {
  const gamesArrive = Promise.withResolvers<void>();
  push.mockReturnValue(gamesArrive.promise);
  renderWithMessages(feed());
  const live = screen.getByRole("button", { name: "Live" });

  fireEvent.click(live);
  expect(live).toHaveAttribute("aria-pressed", "true");
  fireEvent.click(live);

  expect(live).toHaveAttribute("aria-pressed", "false");
  expect(push).toHaveBeenLastCalledWith("/?", { scroll: false });
  await act(async () => gamesArrive.resolve());
});

it("says that the games for a choice are loading, and marks the old answer, until they have arrived", async () => {
  const gamesArrive = Promise.withResolvers<void>();
  push.mockReturnValue(gamesArrive.promise);
  renderWithMessages(feed());
  const content = screen.getByText("No games found").closest("[aria-busy]");
  expect(content).toHaveAttribute("aria-busy", "false");

  fireEvent.click(screen.getByRole("button", { name: "Tennis" }));
  await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Loading…"));
  expect(content).toHaveAttribute("aria-busy", "true");

  await act(async () => gamesArrive.resolve());
  expect(screen.getByRole("status")).toBeEmptyDOMElement();
  expect(content).toHaveAttribute("aria-busy", "false");
});

it("adds the location to the address as it is when the location arrives", async () => {
  const { rerender } = renderWithMessages(feed());
  await browserAsks();

  address.search = new URLSearchParams("gameStatus=SCHEDULED");
  rerender(feed());

  await answerWithLocation();
  expect(replace).toHaveBeenCalledExactlyOnceWith(
    "/?gameStatus=SCHEDULED&lat=30.27&lng=-97.74",
    { scroll: false },
  );
});

it("adds the place name of the IP lookup when the browser refuses the location", async () => {
  vi.stubGlobal("navigator", {
    ...navigator,
    permissions: { query: vi.fn().mockResolvedValue({ state: "denied" }) },
  });
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      Response.json({ latitude: 30.2672, longitude: -97.7431, locationName: "Austin" }),
    ),
  );

  renderWithMessages(feed());

  await waitFor(() =>
    expect(replace).toHaveBeenCalledExactlyOnceWith("/?lat=30.27&lng=-97.74&loc=Austin", {
      scroll: false,
    }),
  );
});

it.each([
  {
    picked: "a street address",
    place: { ...bostonCommon, name: null },
    address: "/?lat=42.36&lng=-71.06&loc=Boston",
  },
  {
    picked: "a named place that is no venue",
    place: bostonCommon,
    address: "/?lat=42.36&lng=-71.06&loc=Boston",
  },
  {
    picked: "a venue",
    place: { ...bostonCommon, venue: { id: "7" } },
    address: "/?lat=42.36&lng=-71.06&loc=Boston+Common",
  },
])("puts no street and no exact point into the address after $picked was chosen", async ({ place, address }) => {
  vi.stubGlobal("navigator", {
    ...navigator,
    permissions: { query: vi.fn().mockResolvedValue({ state: "denied" }) },
  });
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 404 })));
  searchAnswers({
    answer: found([{ ...place, coordinates: { latitude: 42.35512, longitude: -71.0565 } }]),
  });
  renderWithMessages(feed());

  fireEvent.click(await screen.findByRole("button", { name: "Set location" }));
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "Tremont" } });
  fireEvent.mouseDown(screen.getByRole("option"));

  expect(push).toHaveBeenCalledExactlyOnceWith(address, { scroll: false });
});

it("prefers places near the middle of the search that is shown", () => {
  const middle = { latitude: 30.27, longitude: -97.74 };
  renderWithMessages(
    feed({ hasLocation: true, initialFilters: { nearLocation: { ...middle, radiusMeters: 8000 } } }),
  );

  fireEvent.click(screen.getByRole("button", { name: "Change" }));

  expect(searchedNear).toHaveBeenLastCalledWith(middle);
});

import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { authRequest, discoverFeed, gameInfiniteList } = vi.hoisted(() => ({
  authRequest: vi.fn(),
  discoverFeed: vi.fn(),
  gameInfiniteList: vi.fn(),
}));

vi.mock("@/lib/graphql/request", () => ({ authRequest }));
vi.mock("@/lib/graphql/access-token", () => import("../../helpers/accepted-token"));
vi.mock("@/lib/auth-client", () => ({
  useSession: () => ({ data: null, isPending: true }),
}));
vi.mock("next-intl/server", () => ({
  getTranslations: async () => (key: string) => key,
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ children }: { children: React.ReactNode }) => children,
  useRouter: vi.fn(),
}));
vi.mock("@/components/game/game-page-tabs", () => ({ GamePageTabs: () => null }));
vi.mock("@/components/game/game-list-filters", () => ({ GameListFilters: () => null }));
vi.mock("@/components/game/game-list-sort", () => ({ GameListSort: () => null }));
vi.mock("@/components/game/discover-feed", () => ({
  DiscoverFeed: (props: unknown) => {
    discoverFeed(props);
    return <p>discover</p>;
  },
}));
vi.mock("@/components/game/game-infinite-list", () => ({
  GameInfiniteList: (props: unknown) => {
    gameInfiniteList(props);
    return <p>list</p>;
  },
}));

import {
  DiscoverGamesDocument,
  FilteredGamesDocument,
} from "@/app/[locale]/games/games-page.generated";
import GamesPage from "@/app/[locale]/games/page";
import { basketballGameList } from "../../helpers/basketball-game-card";

const games = basketballGameList();

async function openPage(searchParams: Record<string, string>) {
  render(await GamesPage({ searchParams: Promise.resolve(searchParams) }));
}

function sentVariables() {
  return JSON.parse(JSON.stringify(authRequest.mock.lastCall![1]));
}

beforeEach(() => {
  vi.clearAllMocks();
  authRequest.mockResolvedValue({ data: { games } });
});

describe("the discover tab", () => {
  it("asks for games near a location, nearest first", async () => {
    await openPage({ tab: "discover", lat: "30.27", lng: "-97.74", sportType: "TENNIS" });

    expect(authRequest.mock.lastCall![0]).toBe(DiscoverGamesDocument);
    expect(sentVariables()).toEqual({
      input: {
        startAfter: expect.any(String),
        sportType: "TENNIS",
        nearLocation: { latitude: 30.27, longitude: -97.74, radiusMeters: expect.any(Number) },
      },
      sort: [{ field: "DISTANCE", direction: "ASC" }],
    });
    expect(discoverFeed).toHaveBeenCalledWith(
      expect.objectContaining({ initialEdges: games.edges, showFollowing: true }),
    );
  });

  it.each(["CANCELLED", "FORFEITED"])("takes %s, which no chip shows, for no filter", async (gameStatus) => {
    await openPage({ tab: "discover", gameStatus });

    expect(sentVariables().input).not.toHaveProperty("gameStatuses");
    expect(discoverFeed).toHaveBeenCalledWith(expect.objectContaining({ statusChoice: null }));
  });

  it("asks for the finished games of the last 30 days", async () => {
    await openPage({ tab: "discover", gameStatus: "COMPLETE" });

    const { startAfter, gameStatuses } = sentVariables().input;
    expect(gameStatuses).toEqual(["COMPLETE", "FINALIZED"]);
    expect((Date.now() - Date.parse(startAfter)) / 86_400_000).toBeCloseTo(30, 0);
  });
});

describe("the games tab", () => {
  it.each([
    [{}, {}],
    [{ startAfter: "", startBefore: "" }, {}],
    [{ sportType: "CRICKET", gameStatus: "POSTPONED" }, {}],
    [
      { sportType: "TENNIS", gameStatus: "COMPLETE", startAfter: "2026-01-01T00:00:00Z" },
      {
        sportType: "TENNIS",
        gameStatuses: ["COMPLETE", "FINALIZED"],
        startAfter: "2026-01-01T00:00:00Z",
      },
    ],
    [{ gameStatus: "FINALIZED" }, {}],
    [{ gameStatus: "CANCELLED" }, { gameStatuses: ["CANCELLED"] }],
    [{ gameStatus: "FORFEITED" }, { gameStatuses: ["FORFEITED"] }],
    [{ myGames: "true" }, { myGames: true }],
    [{ myGames: "true", myGamesFilter: "invited" }, { invitedToMe: true }],
    [{ myGames: "true", myGamesFilter: "managing" }, { organizedByMe: true }],
  ])("turns the address %j into the filter %j", async (searchParams, input) => {
    await openPage(searchParams);

    expect(authRequest.mock.lastCall![0]).toBe(FilteredGamesDocument);
    expect(sentVariables()).toEqual({
      input,
      sort: [{ field: "START_DATE", direction: "DESC" }],
    });
    const list = JSON.parse(JSON.stringify(gameInfiniteList.mock.lastCall![0]));
    expect(list.filters).toEqual(input);
    expect(list.sort).toEqual(sentVariables().sort[0]);
  });
});

describe.each(["discover", "my"])("the %s tab", (tab) => {
  it("shows the games when errors came with them", async () => {
    authRequest.mockResolvedValue({ data: { games }, errors: [{ message: "part of it failed" }] });

    await openPage({ tab });

    expect(screen.getByText(tab === "discover" ? "discover" : "list")).toBeInTheDocument();
  });

  it("says the games could not be loaded when there is no data", async () => {
    authRequest.mockResolvedValue({ data: null, errors: [{ message: "failed" }] });

    await openPage({ tab });

    expect(screen.getByText("game.errors.loadError")).toBeInTheDocument();
  });
});

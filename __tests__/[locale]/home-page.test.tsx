import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { request, authRequest, discoverFeed } = vi.hoisted(() => ({
  request: vi.fn(),
  authRequest: vi.fn(),
  discoverFeed: vi.fn(),
}));

vi.mock("@/lib/graphql/request", () => ({ request, authRequest }));
vi.mock("@/lib/graphql/access-token", () => ({
  readToken: async () => ({ kind: "noSession" }),
}));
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
vi.mock("@/components/feed/activity-feed", () => ({ ActivityFeed: () => null }));
vi.mock("@/components/home/integrated-hero", () => ({
  IntegratedHero: ({ children }: { children: React.ReactNode }) => children,
}));
vi.mock("@/components/game/discover-feed", () => ({
  DiscoverFeed: (props: unknown) => {
    discoverFeed(props);
    return <p>discover</p>;
  },
}));

import { HomeGamesDocument } from "@/app/[locale]/home.generated";
import HomePage from "@/app/[locale]/page";
import { basketballGameList } from "../helpers/basketball-game-card";

const games = basketballGameList();

async function openPage(searchParams: Record<string, string> = {}) {
  render(await HomePage({ searchParams: Promise.resolve(searchParams) }));
}

function sentVariables() {
  return JSON.parse(JSON.stringify(request.mock.lastCall![1]));
}

beforeEach(() => {
  vi.clearAllMocks();
  request.mockResolvedValue({ data: { games } });
});

describe("the home page of a visitor", () => {
  it("asks for the newest games without reading the session's token", async () => {
    await openPage({ sportType: "TENNIS" });

    expect(request.mock.lastCall![0]).toBe(HomeGamesDocument);
    expect(sentVariables()).toEqual({
      input: {
        startAfter: expect.any(String),
        startBefore: expect.any(String),
        sportType: "TENNIS",
      },
      sort: [{ field: "START_DATE", direction: "DESC" }],
    });
    expect(authRequest).not.toHaveBeenCalled();
    expect(discoverFeed.mock.lastCall![0]).not.toHaveProperty("showFollowing");
  });

  it("asks for the nearest games when it has a location", async () => {
    await openPage({ lat: "30.27", lng: "-97.74" });

    expect(sentVariables()).toEqual({
      input: {
        startAfter: expect.any(String),
        nearLocation: { latitude: 30.27, longitude: -97.74, radiusMeters: expect.any(Number) },
      },
      sort: [{ field: "DISTANCE", direction: "ASC" }],
    });
  });

  it("asks for the finished games of the last 30 days", async () => {
    await openPage({ gameStatus: "COMPLETE" });

    const { startAfter, gameStatuses } = sentVariables().input;
    expect(gameStatuses).toEqual(["COMPLETE", "FINALIZED"]);
    expect((Date.now() - Date.parse(startAfter)) / 86_400_000).toBeCloseTo(30, 0);
  });

  it.each(["CANCELLED", "FORFEITED"])("takes %s, which no chip shows, for no filter", async (gameStatus) => {
    await openPage({ gameStatus });

    expect(sentVariables().input).not.toHaveProperty("gameStatuses");
    expect(discoverFeed).toHaveBeenCalledWith(expect.objectContaining({ statusChoice: null }));
  });

  it("shows the games when errors came with them", async () => {
    request.mockResolvedValue({ data: { games }, errors: [{ message: "part of it failed" }] });

    await openPage();

    expect(screen.getByText("discover")).toBeInTheDocument();
  });

  it("says the games could not be loaded when there is no data", async () => {
    request.mockResolvedValue({ data: null, errors: [{ message: "failed" }] });

    await openPage();

    expect(screen.getByText("game.errors.loadError")).toBeInTheDocument();
  });
});

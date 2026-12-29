import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { authExchange, discoverFeed } = vi.hoisted(() => ({
  authExchange: vi.fn(),
  discoverFeed: vi.fn(),
}));

vi.mock("@/lib/graphql/request", () => ({ authExchange }));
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
vi.mock("@/hooks/use-latest-params", () => ({
  LatestParamsProvider: ({ children }: { children: React.ReactNode }) => children,
}));
vi.mock("@/features/home/activity-feed", () => ({ ActivityFeed: () => null }));
vi.mock("@/features/home/integrated-hero", () => ({
  IntegratedHero: ({ children }: { children: React.ReactNode }) => children,
}));
vi.mock("@/features/find-games/discover-feed", () => ({
  DiscoverFeed: (props: unknown) => {
    discoverFeed(props);
    return <p>discover</p>;
  },
}));

import HomePage from "@/app/[locale]/page";
import { GamesDocument } from "@/features/find-games/reads/games.generated";
import { basketballGameList } from "../helpers/basketball-game-card";
import { renderWithMessages } from "../helpers/render-with-messages";

const games = basketballGameList();

async function openPage(searchParams: Record<string, string> = {}) {
  renderWithMessages(<>{await HomePage({ searchParams: Promise.resolve(searchParams) })}</>);
}

beforeEach(() => {
  vi.clearAllMocks();
  authExchange.mockResolvedValue({ kind: "answer", data: { games }, errors: [] });
});

describe("the home page of a visitor", () => {
  it("shows the games it asked for, and says nothing about who follows whom", async () => {
    await openPage({ sportType: "TENNIS" });

    const [document, { input, sort }] = authExchange.mock.lastCall!;
    expect(document).toBe(GamesDocument);
    expect(input).toMatchObject({ sportType: "TENNIS" });
    const feed = discoverFeed.mock.lastCall![0];
    expect(feed).toMatchObject({ firstPage: games, initialFilters: input, initialSort: sort[0] });
    expect(feed).not.toHaveProperty("showFollowing");
  });

  it("says that it couldn't load when the games cannot be read", async () => {
    authExchange.mockResolvedValue({ kind: "unanswered", reference: null });

    await openPage();

    expect(screen.getByRole("heading", { name: "This page couldn't load." })).toBeInTheDocument();
  });
});

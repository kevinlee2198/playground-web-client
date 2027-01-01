import { screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { authExchange, discoverFeed, gameInfiniteList } = vi.hoisted(() => ({
  authExchange: vi.fn(),
  discoverFeed: vi.fn(),
  gameInfiniteList: vi.fn(),
}));

vi.mock("@/lib/graphql/request", () => ({ authExchange }));
vi.mock("@/lib/graphql/access-token", () => import("../../helpers/accepted-token"));
vi.mock("@/components/auth/load-account-state", () => import("../../helpers/active-account"));
vi.mock("@/lib/auth-client", () => ({
  useSession: () => ({ data: null, isPending: true }),
}));
vi.mock("next-intl/server", () => ({
  getTranslations: async () => (key: string) => key,
}));
vi.mock("@/i18n/navigation", () => ({
  Link: (props: React.ComponentProps<"a">) => <a {...props} />,
  useRouter: vi.fn(),
}));
vi.mock("@/hooks/use-latest-params", () => ({
  LatestParamsProvider: ({ children }: { children: React.ReactNode }) => children,
  useLatestParams: () => ({ isOpening: false, hasOpened: false }),
}));
vi.mock("@/features/find-games/game-page-tabs", () => ({ GamePageTabs: () => null }));
vi.mock("@/features/find-games/game-list-controls", () => ({
  GameListControls: ({ children }: { children: React.ReactNode }) => children,
}));
vi.mock("@/features/find-games/discover-feed", () => ({
  DiscoverFeed: (props: unknown) => {
    discoverFeed(props);
    return <p>discover</p>;
  },
}));
vi.mock("@/features/find-games/game-infinite-list", () => ({
  GameInfiniteList: (props: unknown) => {
    gameInfiniteList(props);
    return <p>list</p>;
  },
}));

import GamesPage from "@/app/[locale]/games/page";
import { GamesDocument } from "@/features/find-games/reads/games.generated";
import { MyLeaguesDocument } from "@/features/league/reads/my-leagues.generated";
import { MyGroupsDocument } from "@/features/group/reads/my-groups.generated";
import { mockMyGroups } from "../../../tests/fixtures/mock-data/group-page";
import { mockMyLeagues } from "../../../tests/fixtures/mock-data/league";
import { basketballGameList } from "../../helpers/basketball-game-card";
import { renderWithMessages } from "../../helpers/render-with-messages";

const games = basketballGameList();

async function openPage(searchParams: Record<string, string>) {
  renderWithMessages(<>{await GamesPage({ searchParams: Promise.resolve(searchParams) })}</>);
}

function sentVariables() {
  return JSON.parse(JSON.stringify(authExchange.mock.lastCall![1]));
}

beforeEach(() => {
  vi.clearAllMocks();
  authExchange.mockResolvedValue({ kind: "answer", data: { games }, errors: [] });
});

describe("the discover tab", () => {
  it("shows the games it asked for", async () => {
    await openPage({ tab: "discover", lat: "30.27", lng: "-97.74" });

    const [document, { input, sort }] = authExchange.mock.lastCall!;
    expect(document).toBe(GamesDocument);
    expect(input.nearLocation).toMatchObject({ latitude: 30.27, longitude: -97.74 });
    expect(discoverFeed).toHaveBeenCalledWith(
      expect.objectContaining({
        firstPage: games,
        initialFilters: input,
        initialSort: sort[0],
        showFollowing: true,
      }),
    );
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
        gameStatuses: ["COMPLETE", "FINALIZED", "FORFEITED"],
        startAfter: "2026-01-01T00:00:00Z",
      },
    ],
    [{ gameStatus: "FINALIZED" }, {}],
    [{ gameStatus: "CANCELLED" }, { gameStatuses: ["CANCELLED"] }],
    [{ gameStatus: "FORFEITED" }, {}],
    [{ myGames: "true" }, { myGames: true }],
    [{ myGames: "true", myGamesFilter: "notAnswered" }, { notAnsweredByMe: true }],
    [{ myGames: "true", myGamesFilter: "managing" }, { organizedByMe: true }],
  ])("turns the address %j into the filter %j", async (searchParams, input) => {
    await openPage(searchParams);

    expect(authExchange.mock.lastCall![0]).toBe(GamesDocument);
    expect(sentVariables()).toEqual({
      input,
      sort: [{ field: "START_DATE", direction: "DESC" }],
    });
    const list = JSON.parse(JSON.stringify(gameInfiniteList.mock.lastCall![0]));
    expect(list.filters).toEqual(input);
    expect(list.sort).toEqual(sentVariables().sort[0]);
  });
});

describe("the groups and leagues tab", () => {
  const answer = (data: object | null) => ({ kind: "answer", data, errors: data ? [] : [{}] });

  function answerBoth({
    groups = { myGroups: mockMyGroups() },
    leagues = { myLeagues: mockMyLeagues() },
  }: { groups?: object | null; leagues?: object | null } = {}) {
    authExchange.mockImplementation(async (document) =>
      answer(document === MyGroupsDocument ? groups : leagues),
    );
  }

  const NO_GROUPS = { myGroups: mockMyGroups([]) };
  const NO_LEAGUES = { myLeagues: mockMyLeagues([]) };

  it("asks for the groups and the leagues of the person, and leads to them and to a new group", async () => {
    answerBoth();
    await openPage({ tab: "groups" });

    expect(authExchange.mock.calls).toEqual([
      [MyGroupsDocument, {}, { auth: "required" }],
      [MyLeaguesDocument, {}, { auth: "required" }],
    ]);
    const groups = screen.getByRole("region", { name: "groups.mine" });
    expect(within(groups).getByRole("link", { name: /Tuesday Hoops/ })).toHaveAttribute(
      "href",
      "/group/group-1",
    );
    const leagues = screen.getByRole("region", { name: "leagues.mine.heading" });
    expect(within(leagues).getByRole("link", { name: /Autumn League/ })).toHaveAttribute(
      "href",
      "/league/7",
    );
    expect(screen.getByRole("link", { name: "groups.new.title" })).toHaveAttribute(
      "href",
      "/group/new",
    );
  });

  it.each([
    ["groups", { leagues: NO_LEAGUES }, "groups.mine"],
    ["leagues", { groups: NO_GROUPS }, "leagues.mine.heading"],
  ])("shows only the %s of somebody who has nothing else", async (_what, answers, shown) => {
    answerBoth(answers);
    await openPage({ tab: "groups" });

    expect(screen.getAllByRole("region")).toHaveLength(1);
    expect(screen.getByRole("region", { name: shown })).toBeInTheDocument();
  });

  it("says so when the person is in no group and no league, and still offers a new group", async () => {
    answerBoth({ groups: NO_GROUPS, leagues: NO_LEAGUES });
    await openPage({ tab: "groups" });

    expect(screen.getByText("groups.none")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "groups.new.title" })).toBeInTheDocument();
  });

  it.each([
    ["groups", { groups: null }, /Autumn League/],
    ["leagues", { leagues: null }, /Tuesday Hoops/],
  ])("shows the others when the %s cannot be read", async (_what, answers, other) => {
    answerBoth(answers);
    await openPage({ tab: "groups" });

    expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong");
    expect(screen.getByRole("link", { name: other })).toBeInTheDocument();
  });
});

it("shows the games for a part that does not exist", async () => {
  await openPage({ tab: "teams" });

  expect(authExchange.mock.lastCall![0]).toBe(GamesDocument);
  expect(gameInfiniteList).toHaveBeenCalled();
});

it.each(["discover", "my", "groups"])(
  "the %s tab says that its content could not be loaded, below the tabs",
  async (tab) => {
    authExchange.mockResolvedValue({ kind: "answer", data: null, errors: [{}] });

    await openPage({ tab });

    expect(screen.getByRole("heading", { name: "nav.games" })).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong");
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  },
);

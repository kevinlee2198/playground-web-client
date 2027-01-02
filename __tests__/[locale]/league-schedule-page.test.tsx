import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LeaguePageDocument } from "@/features/league/league-page.generated";
import { SeasonTeamsDocument } from "@/features/league/reads/season-teams.generated";
import {
  SchedulePageDocument,
  type SchedulePageQuery,
} from "@/features/league/schedule/schedule-page.generated";
import {
  mockLeague,
  mockSeason,
  mockSeasonTeam,
  mockSeasonTeams,
} from "../../tests/fixtures/mock-data/league";
import { renderWithMessages } from "../helpers/render-with-messages";
import { SIGNED_IN } from "../helpers/token-results";

const { authExchange, scheduleProps } = vi.hoisted(() => ({
  authExchange: vi.fn(),
  scheduleProps: vi.fn(),
}));

vi.mock("@/lib/graphql/request", () => ({ authExchange }));
vi.mock("@/lib/graphql/access-token", () => ({ readToken: async () => SIGNED_IN }));
vi.mock("@/components/auth/load-account-state", () => import("../helpers/active-account"));
vi.mock("@/i18n/navigation", () => ({
  Link: (props: React.ComponentProps<"a">) => <a {...props} />,
  useRouter: vi.fn(),
}));
vi.mock("@/lib/auth-client", () => ({
  signInWithKeycloak: vi.fn(),
  useSession: () => ({ data: null, isPending: true }),
}));
vi.mock("next-intl/server", () => import("../helpers/server-translations"));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("not found");
  },
}));
vi.mock("@/features/league/schedule/schedule", () => ({
  Schedule: (props: object) => {
    scheduleProps(props);
    return null;
  },
}));

import SchedulePage from "@/app/[locale]/league/[id]/schedule/page";

type AskedSeason = NonNullable<NonNullable<SchedulePageQuery["league"]>["season"]>;

const NORTH = { id: "n", name: "North", canDelete: false };
const SOUTH = { id: "s", name: "South", canDelete: false };
const SPLIT = [NORTH, SOUTH];

const TEAMS = [
  mockSeasonTeam({ id: "1", name: "Reds", division: { id: "n" } }),
  mockSeasonTeam({ id: "2", name: "Blues", division: { id: "n" } }),
  mockSeasonTeam({ id: "3", name: "Greens", division: { id: "s" } }),
];

function answerWith({
  league = mockLeague({ seasons: { edges: [{ node: mockSeason({ canUpdate: true }) }] } }),
  asked = { canPublishSchedule: true, divisions: [] },
  teams = TEAMS,
}: {
  league?: ReturnType<typeof mockLeague>;
  asked?: AskedSeason;
  teams?: typeof TEAMS;
} = {}) {
  const answers = new Map<string, object>([
    [LeaguePageDocument, { league }],
    [SchedulePageDocument, { league: { season: asked } }],
    [SeasonTeamsDocument, { league: { season: mockSeasonTeams(teams) } }],
  ]);
  authExchange.mockImplementation(async (document: string) => ({
    kind: "answer",
    data: answers.get(document),
    errors: [],
  }));
}

function splitSeason(canPublishNorth: boolean) {
  const season = mockSeason({ canUpdate: true, divisions: SPLIT });
  answerWith({
    league: mockLeague({ seasons: { edges: [{ node: season }] } }),
    asked: {
      canPublishSchedule: false,
      divisions: [
        { id: "n", canPublishSchedule: canPublishNorth },
        { id: "s", canPublishSchedule: false },
      ],
    },
  });
}

async function open(address: { season?: string; division?: string } = {}) {
  const props = { params: Promise.resolve({ id: "7" }), searchParams: Promise.resolve(address) };
  renderWithMessages(<>{await SchedulePage(props)}</>);
}

const teamNames = () =>
  scheduleProps.mock.lastCall![0].teams.map(({ name }: { name: string }) => name);

beforeEach(() => vi.resetAllMocks());

describe("who gets the page", () => {
  it("is nobody who cannot change the season", async () => {
    answerWith({ league: mockLeague() });
    await expect(open()).rejects.toThrow("not found");
  });

  it("is nobody for a season that is not in the league", async () => {
    answerWith();
    await expect(open({ season: "99" })).rejects.toThrow("not found");
  });
});

describe("the season", () => {
  const seasons = {
    edges: ["73", "72", "71"].map((id) => ({
      node: mockSeason({ id, name: `Season ${id}`, canUpdate: true }),
    })),
  };

  it.each([
    ["the one in the address", "71", { id: "72" }, "71"],
    ["the current one", undefined, { id: "72" }, "72"],
    ["the newest one", undefined, null, "73"],
  ])("is %s", async (_which, season, currentSeason, shown) => {
    answerWith({ league: mockLeague({ seasons, currentSeason }) });
    await open({ season });

    expect(scheduleProps.mock.lastCall![0].seasonId).toBe(shown);
    expect(screen.getByText(`Autumn League · Season ${shown}`)).toBeVisible();
  });
});

describe("what can be made", () => {
  it("is a schedule for the whole season, from today at the league's place", async () => {
    answerWith({
      league: mockLeague({
        timezone: "Pacific/Kiritimati",
        seasons: { edges: [{ node: mockSeason({ canUpdate: true, divisions: SPLIT }) }] },
      }),
    });
    await open({ division: "gone" });

    expect(scheduleProps.mock.lastCall![0]).toMatchObject({
      divisionId: undefined,
      today: Temporal.Now.plainDateISO("Pacific/Kiritimati").toString(),
    });
    expect(teamNames()).toEqual(["Reds", "Blues", "Greens"]);
  });

  it("is a schedule for the chosen division, with its teams only", async () => {
    splitSeason(true);
    await open({ division: "n" });

    expect(scheduleProps.mock.lastCall![0].divisionId).toBe("n");
    expect(teamNames()).toEqual(["Reds", "Blues"]);
    expect(screen.getByText("Autumn League · Autumn 2026 · North")).toBeVisible();
  });

  it("is a choice of the divisions when the season cannot have one of its own", async () => {
    splitSeason(true);
    await open();

    expect(screen.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual([
      "/league/7/schedule?season=71&division=n",
      "/league/7/schedule?season=71&division=s",
    ]);
    expect(scheduleProps).not.toHaveBeenCalled();
  });

  it.each([
    ["a division", () => splitSeason(false), { division: "n" }],
    [
      "a season without divisions",
      () => answerWith({ asked: { canPublishSchedule: false, divisions: [] } }),
      {},
    ],
  ])("is nothing for %s that says no", async (_what, prepare, address) => {
    prepare();
    await open(address);

    expect(screen.getByText(/^You can't make a schedule here right now\./)).toBeVisible();
    expect(screen.getByRole("link", { name: "Back to the league" })).toHaveAttribute(
      "href",
      "/league/7?season=71",
    );
    expect(scheduleProps).not.toHaveBeenCalled();
  });

  it.each([
    [40, true],
    [41, false],
  ])("for %i teams is a schedule: %s", async (count, hasForm) => {
    answerWith({ teams: Array.from({ length: count }, (_, i) => mockSeasonTeam({ id: `${i}` })) });
    await open();

    expect(scheduleProps).toHaveBeenCalledTimes(hasForm ? 1 : 0);
    expect(screen.queryAllByText("There are 41 teams. 40 is the most for one schedule.")).toHaveLength(
      hasForm ? 0 : 1,
    );
  });
});

import { GameStats } from "@/features/stats/game-stats";
import type { GameDetailFragment } from "@/features/game/game-detail.generated";
import {
  GameKind,
  GameResultState,
  GameStatus,
  ParticipationType,
  SportType,
} from "@/graphql/enums.generated";
import {
  type GameStatsSnapshot,
  SPORT_CATEGORIES,
  type StatCategoryKey,
  type StatsFragment,
} from "@/features/stats/categories";
import messages from "../../../messages/en.json";
import {
  athleteIdOf,
  mockAthletes,
  mockGuest,
  mockResult,
  mockSingles,
  mockTeam,
  mockUserRef,
  nameless,
  nothingAllowed,
  type MockPerson,
  type MockSide,
  type MockUserRef,
} from "../../../tests/fixtures/mock-data/games";
import { mockBasketballStatsRow } from "../../../tests/fixtures/mock-data/game-stats";
import { renderWithMessages } from "../../helpers/render-with-messages";
import { StatsProviders, storeOf } from "../../helpers/sortable-stats-grid";
import { CATEGORY_KEYS, statFieldsOf } from "../../helpers/stat-fields";
import { unknownSport } from "../../helpers/unknown-sport";
import { fireEvent, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));

vi.mock("@/i18n/navigation", () => ({ useRouter: () => ({ refresh }) }));

const alice = mockUserRef("1", "Alice");
const bob = mockUserRef("2", "Bob");
const carol = mockUserRef("3", "Carol");
const guest = mockGuest("Gus Guest");

const STAFF = { canEnterStats: true };
const SELF_REPORTER = { canEnterOwnStats: true };
const WATCHER = nothingAllowed;
const CONFIRMED = { ...STAFF, kind: GameKind.REGULAR, result: mockResult() };

type RowOfEveryCategory = {
  [K in StatCategoryKey]: (row: StatsFragment<K>) => void;
}[StatCategoryKey] extends (row: infer Row) => void
  ? Row
  : never;

function rowAt(athleteId: string, value: 1 | null) {
  const fields = CATEGORY_KEYS.flatMap(statFieldsOf).map((field) => [field, value]);
  return {
    ...Object.fromEntries(fields),
    id: `row-${athleteId}`,
    athlete: { id: athleteId },
  } as RowOfEveryCategory;
}

const rowOf = (player: MockUserRef) => rowAt(athleteIdOf(player), 1);
const clearedRowOf = (player: MockUserRef) => rowAt(athleteIdOf(player), null);

function team(id: string, name: string | null, people: MockPerson[]): MockSide {
  return mockTeam({ id, name, athletes: mockAthletes(...people) });
}

function teamGame(overrides: Partial<GameDetailFragment> = {}): GameDetailFragment {
  return {
    id: "1",
    sportType: SportType.BASKETBALL,
    gameStatus: GameStatus.COMPLETE,
    kind: null,
    result: null,
    ...WATCHER,
    participationType: ParticipationType.TEAM,
    sides: [team("10", "Home", [alice, nameless]), team("11", "Away", [bob])],
    ...overrides,
  } as GameDetailFragment;
}

function singlesGame(
  people: (MockPerson | null)[],
  overrides: Partial<GameDetailFragment> = {},
) {
  return teamGame({
    sportType: SportType.TENNIS,
    participationType: ParticipationType.INDIVIDUAL,
    sides: people.map((person, index) => mockSingles(person, { id: String(10 + index) })),
    ...overrides,
  });
}

function renderStats(
  game: GameDetailFragment,
  stats: GameStatsSnapshot,
  currentUserId: string | null = null,
) {
  const element = (shownGame: GameDetailFragment, shownStats: GameStatsSnapshot) => (
    <StatsProviders store={storeOf(shownStats)}>
      <GameStats game={shownGame} currentUserId={currentUserId} />
    </StatsProviders>
  );
  const view = renderWithMessages(element(game, stats));
  return {
    container: view.container,
    update: (nextGame: GameDetailFragment, nextStats: GameStatsSnapshot = stats) =>
      view.rerender(element(nextGame, nextStats)),
  };
}

function statsSection() {
  return screen.queryByRole("region", { name: "Stats" });
}

function headings(): string[] {
  return screen
    .queryAllByRole("heading")
    .map((heading) => `${heading.tagName} ${heading.textContent}`);
}

function trigger(name: RegExp) {
  return screen.getByRole("button", { name });
}

function openAll() {
  for (const button of screen.queryAllByRole("button", { expanded: false })) fireEvent.click(button);
}

function gridText(grid: HTMLElement): string {
  const name = (grid.getAttribute("aria-labelledby") ?? "")
    .split(" ")
    .map((id) => document.getElementById(id)?.textContent)
    .join(" ");
  const players = within(grid)
    .queryAllByRole("rowheader")
    .map((header) => header.querySelector("[data-truncate]")?.textContent);
  return `${name}: ${players.join(", ")}`;
}

function grids(): string[] {
  openAll();
  return screen.getAllByRole("button", { expanded: true }).map((button) => {
    const panel = document.getElementById(button.getAttribute("aria-controls") ?? "");
    const grid = panel && within(panel).queryByRole("grid");
    return grid ? gridText(grid) : (panel?.textContent ?? "");
  });
}

beforeEach(() => {
  refresh.mockClear();
});

describe("when the stats section shows", () => {
  it.each(Object.values(GameStatus))("shows it for a %s game that has stats", (gameStatus) => {
    renderStats(teamGame({ gameStatus }), { BASKETBALL: [rowOf(alice)] });

    expect(statsSection()).toBeInTheDocument();
    expect(grids()).toEqual(["Home: Alice", "No stats yet"]);
  });

  it.each(Object.values(GameStatus))(
    "shows nothing for a %s game without stats to someone who may not enter any",
    (gameStatus) => {
      const { container } = renderStats(teamGame({ gameStatus }), { BASKETBALL: [] });

      expect(container).toBeEmptyDOMElement();
    },
  );

  it.each([
    ["anyone's stats", STAFF],
    ["their own stats", SELF_REPORTER],
  ])("shows it without stats to someone who may enter %s", (_what, answers) => {
    renderStats(teamGame(answers), { BASKETBALL: [] });

    expect(statsSection()).toBeInTheDocument();
    expect(trigger(/^Home/)).toBeInTheDocument();
  });

  it("shows nothing when the only stats belong to someone who is no longer in the game", () => {
    renderStats(teamGame(), { BASKETBALL: [rowOf(carol)] });

    expect(statsSection()).toBeNull();
  });

  it("shows nothing for a row whose values were all cleared", () => {
    const { container } = renderStats(teamGame(), { BASKETBALL: [clearedRowOf(alice)] });

    expect(container).toBeEmptyDOMElement();
  });

  it("leaves out a section whose only rows were cleared", () => {
    renderStats(teamGame({ sportType: SportType.BASEBALL }), {
      BASEBALL_BATTING: [clearedRowOf(alice)],
      BASEBALL_PITCHING: [rowOf(alice), clearedRowOf(bob)],
    });

    expect(grids()).toEqual(["Pitching Home: Alice", "No stats yet"]);
  });

  it("says there are no stats yet when a game has no players to enter them for", () => {
    renderStats(teamGame({ ...STAFF, sides: [] }), { BASKETBALL: [] });

    expect(within(statsSection()!).getByText("No stats yet")).toBeInTheDocument();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("shows nothing for a sport the app does not know, whoever looks", () => {
    renderStats(teamGame({ ...unknownSport, ...STAFF }), {});

    expect(statsSection()).toBeNull();
    expect(headings()).toEqual([]);
  });
});

describe("the groups of players", () => {
  it("puts each row under its team and leaves out players on no roster", () => {
    renderStats(teamGame(), { BASKETBALL: [rowOf(alice), rowOf(bob), rowOf(carol)] });

    expect(grids()).toEqual(["Home: Alice", "Away: Bob"]);
  });

  it("counts members without a name, as the team card does", () => {
    renderStats(teamGame(), { BASKETBALL: [rowOf(alice)] });

    expect(trigger(/^Home/)).toHaveTextContent("2 members");
    expect(trigger(/^Away/)).toHaveTextContent("1 member");
  });

  it("puts the sides of a singles game together, and counts a player without a name but no empty side", () => {
    renderStats(singlesGame([alice, nameless, null]), { TENNIS: [rowOf(alice), rowOf(carol)] });

    expect(trigger(/^Players/)).toHaveTextContent("2 members");
    expect(grids()).toEqual(["Players: Alice"]);
  });

  it.each([
    ["a singles game", singlesGame([alice, guest]), "Players"],
    ["a team", teamGame({ sides: [team("10", "Home", [alice, guest])] }), "Home"],
  ])("gives a guest with stats a row in %s", (_where, game, name) => {
    const guestId = game.sides.at(-1)!.athletes.at(-1)!.id;
    const rows = [rowOf(alice), rowAt(guestId, 1)];
    renderStats(game, { BASKETBALL: rows, TENNIS: rows });

    expect(trigger(new RegExp(`^${name}`))).toHaveTextContent("2 members");
    expect(grids()).toEqual([`${name}: Alice, Gus Guest`]);
  });

  it("gives every person a row in the order of the team, guests and people without a name included", () => {
    const sides = [team("10", "Home", [nameless, bob, guest, alice])];
    renderStats(teamGame({ ...STAFF, sides }), { BASKETBALL: [] });

    expect(grids()).toEqual(["Home: Athlete, Bob, Gus Guest, Alice"]);
  });

  it("tells two people without a name apart by their position, and gives each their own numbers", () => {
    const home = team("10", "Home", [alice, nameless, nameless]);
    const points = (athleteId: string, value: number) =>
      mockBasketballStatsRow({ id: `row-${athleteId}`, athlete: { id: athleteId }, points: value });
    renderStats(teamGame({ sides: [home] }), {
      BASKETBALL: [points(home.athletes[1].id, 4), points(home.athletes[2].id, 6)],
    });
    openAll();

    expect(screen.getAllByRole("rowheader").map((row) => row.textContent)).toEqual([
      expect.stringContaining("Athlete"),
      expect.stringContaining("Athlete"),
    ]);
    expect(screen.getByRole("rowheader", { name: "Athlete (2 of 3)" })).toBeInTheDocument();
    expect(screen.getByRole("gridcell", { name: "Athlete (2 of 3), Points, 4" })).toHaveTextContent("4");
    expect(screen.getByRole("gridcell", { name: "Athlete (3 of 3), Points, 6" })).toHaveTextContent("6");
  });

  it("gives an account that is in the game twice a row for each place", () => {
    const [first] = mockAthletes(alice);
    const home = { ...team("10", "Home", []), athletes: [first, { ...first, id: "second" }] };
    renderStats(teamGame({ sides: [home] }), {
      BASKETBALL: [
        mockBasketballStatsRow({ id: "a", athlete: { id: first.id }, points: 3 }),
        mockBasketballStatsRow({ id: "b", athlete: { id: "second" }, points: 8 }),
      ],
    });
    openAll();

    expect(screen.getByRole("gridcell", { name: "Alice (1 of 2), Points, 3" })).toBeInTheDocument();
    expect(screen.getByRole("gridcell", { name: "Alice (2 of 2), Points, 8" })).toBeInTheDocument();
  });

  it("has no group for a singles game with nobody in it", () => {
    renderStats(singlesGame([null, null], STAFF), { TENNIS: [] });

    expect(within(statsSection()!).getByText("No stats yet")).toBeInTheDocument();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("shows nothing for a singles game between guests to someone who may not enter stats", () => {
    renderStats(singlesGame([guest, guest]), { TENNIS: [] });

    expect(statsSection()).toBeNull();
  });
});

describe("a team without rows", () => {
  const sides = [team("10", "Home", [guest]), team("11", "Away", [alice])];

  it.each([
    ["only their own", SELF_REPORTER],
    ["none", WATCHER],
  ])("says there are no stats yet to someone who may enter %s", (_what, answers) => {
    renderStats(teamGame({ ...answers, sides }), { BASKETBALL: [rowOf(alice)] });

    expect(grids()).toEqual(["No stats yet", "Away: Alice"]);
  });

  it("says so to someone who may enter stats when nobody is on it", () => {
    renderStats(teamGame({ ...STAFF, sides: [team("10", "Home", [])] }), {});

    expect(grids()).toEqual(["No stats yet"]);
  });
});

describe("the rows someone who enters stats gets", () => {
  it("are all players of each team in every section, stats or not", () => {
    renderStats(teamGame({ sportType: SportType.BASEBALL, ...STAFF }), {});

    expect(grids()).toEqual(
      ["Batting", "Pitching", "Fielding"].flatMap((name) => [
        `${name} Home: Alice, Athlete`,
        `${name} Away: Bob`,
      ]),
    );
  });

  it("are their own on their team, and players with stats, when they enter only their own", () => {
    renderStats(teamGame(SELF_REPORTER), { BASKETBALL: [] }, "2");

    expect(grids()).toEqual(["No stats yet", "Away: Bob"]);
    expect(screen.getByRole("rowheader", { name: "Bob You" })).toBeInTheDocument();
  });
});

describe("the sections of baseball and football", () => {
  const SECTIONS = [
    [SportType.BASEBALL, "BASEBALL_PITCHING", ["Batting", "Pitching", "Fielding"], "Pitching"],
    [
      SportType.FOOTBALL,
      "FOOTBALL_DEFENSIVE",
      ["Offense", "Defense", "Special Teams"],
      "Defense",
    ],
  ] as const;

  it.each(SECTIONS)(
    "shows someone watching a %s game only those with stats",
    (sportType, category, _all, name) => {
      renderStats(teamGame({ sportType }), { [category]: [rowOf(alice)] });

      expect(headings()).toEqual([
        "H2 Stats",
        `H3 ${name}`,
        "H4 Home2 members",
        "H4 Away1 member",
      ]);
      expect(grids()).toEqual([`${name} Home: Alice`, "No stats yet"]);
    },
  );

  it.each(
    SECTIONS.flatMap(([sportType, _category, all]) => [
      { sportType, all, who: "anyone's", answers: STAFF },
      { sportType, all, who: "their own", answers: SELF_REPORTER },
    ]),
  )(
    "shows all of a $sportType game, in order, to someone who may enter $who stats",
    ({ sportType, all, answers }) => {
      renderStats(teamGame({ sportType, ...answers }), {});

      expect(screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual(all);
    },
  );
});

describe("headings", () => {
  const ONE_TABLE = Object.values(SportType).filter(
    (sportType) => SPORT_CATEGORIES[sportType].length === 1,
  );

  it.each(ONE_TABLE)("puts the teams of a %s game right under Stats", (sportType) => {
    const [category] = SPORT_CATEGORIES[sportType];
    renderStats(teamGame({ sportType }), { [category]: [rowOf(alice)] });

    expect(headings()).toEqual(["H2 Stats", "H3 Home2 members", "H3 Away1 member"]);
    expect(grids()[0]).toBe("Home: Alice");
  });

  it("keeps each team's button inside its heading and ties it to what it opens", () => {
    renderStats(teamGame(STAFF), { BASKETBALL: [rowOf(alice)] });

    const button = within(screen.getByRole("heading", { name: /^Home/ })).getByRole("button");
    expect(button).toHaveAttribute("aria-expanded", "true");
    const panel = document.getElementById(button.getAttribute("aria-controls")!);
    expect(panel).toHaveTextContent("Alice");
  });
});

describe("names a person entered", () => {
  function translateOf(name: string) {
    return screen.getByText(name).getAttribute("translate");
  }

  it("are left as written by a browser that translates the page", () => {
    const sides = [team("10", "Home", [alice]), team("11", null, [bob, carol])];
    renderStats(teamGame({ ...STAFF, sides }), {});

    expect(translateOf("Home")).toBe("no");
    expect(translateOf("Bob & Carol")).toBe("no");
  });

  it("are not the app's own words for a group", () => {
    renderStats(teamGame({ ...STAFF, sides: [team("10", null, [])] }), {});
    expect(translateOf(messages.leagues.team.unnamed)).toBeNull();

    renderStats(singlesGame([alice, bob], STAFF), {});
    expect(translateOf("Players")).toBeNull();
  });
});

describe("the sort of a team's grid", () => {
  it("survives closing and opening the team, and stays with that team", () => {
    renderStats(teamGame(STAFF), { BASKETBALL: [rowOf(alice), rowOf(bob)] });
    const assists = (name: string) =>
      within(screen.getByRole("grid", { name })).getByRole("columnheader", { name: "Assists" });
    fireEvent.click(within(assists("Home")).getByRole("button"));

    fireEvent.click(trigger(/^Home/));
    expect(screen.queryByRole("grid", { name: "Home" })).toBeNull();
    fireEvent.click(trigger(/^Home/));

    expect(assists("Home")).toHaveAttribute("aria-sort", "ascending");
    expect(assists("Away")).not.toHaveAttribute("aria-sort");
  });
});

describe("whether a team's stats are open", () => {
  const stats: GameStatsSnapshot = { BASKETBALL: [rowOf(alice)] };

  it.each<[boolean, string, GameStatus, Partial<GameDetailFragment>]>([
    [true, "someone who may enter stats", GameStatus.SCHEDULED, STAFF],
    [true, "someone who may enter stats", GameStatus.IN_PROGRESS, STAFF],
    [true, "someone who may enter stats", GameStatus.COMPLETE, STAFF],
    [
      false,
      "whoever runs a game they closed for the players",
      GameStatus.COMPLETE,
      { ...STAFF, canUnfinalizeResults: true },
    ],
    [false, "an admin once the result is confirmed", GameStatus.COMPLETE, CONFIRMED],
    [
      true,
      "an admin while the result is not confirmed",
      GameStatus.COMPLETE,
      { ...CONFIRMED, result: mockResult({ state: GameResultState.NOT_CONFIRMED }) },
    ],
    [false, "someone who may enter only their own", GameStatus.IN_PROGRESS, SELF_REPORTER],
    [false, "someone watching", GameStatus.IN_PROGRESS, WATCHER],
  ])("starts as %s for %s in a %s game", (open, _who, gameStatus, answers) => {
    renderStats(teamGame({ gameStatus, ...answers }), stats);

    expect(trigger(/^Home/)).toHaveAttribute("aria-expanded", String(open));
    expect(trigger(/^Away/)).toHaveAttribute("aria-expanded", String(open));
  });

  it("opens when the right to enter stats arrives during the visit", () => {
    const { update } = renderStats(teamGame({ gameStatus: GameStatus.SCHEDULED }), stats);

    update(teamGame({ gameStatus: GameStatus.IN_PROGRESS, ...STAFF }));

    expect(trigger(/^Home/)).toHaveAttribute("aria-expanded", "true");
  });

  it("leaves closed what the person closed before the right arrived", () => {
    const { update } = renderStats(teamGame({ gameStatus: GameStatus.SCHEDULED }), stats);
    fireEvent.click(trigger(/^Home/));
    fireEvent.click(trigger(/^Home/));

    update(teamGame({ gameStatus: GameStatus.IN_PROGRESS, ...STAFF }));

    expect(trigger(/^Home/)).toHaveAttribute("aria-expanded", "false");
    expect(trigger(/^Away/)).toHaveAttribute("aria-expanded", "true");
  });

  it("leaves closed what the person closed when the right goes and comes back", () => {
    const { update } = renderStats(teamGame(STAFF), stats);
    fireEvent.click(trigger(/^Home/));

    update(teamGame());
    update(teamGame(STAFF));

    expect(trigger(/^Home/)).toHaveAttribute("aria-expanded", "false");
  });

  it("does not close anything when the result becomes final", () => {
    const { update } = renderStats(teamGame(STAFF), stats);

    update(teamGame(CONFIRMED));

    expect(trigger(/^Home/)).toHaveAttribute("aria-expanded", "true");
  });

  it("remembers the person's choice across a failed and repeated read", () => {
    const { update } = renderStats(teamGame(STAFF), stats);
    fireEvent.click(trigger(/^Home/));

    update(teamGame(STAFF), { BASKETBALL: null });
    update(teamGame(STAFF), stats);

    expect(trigger(/^Home/)).toHaveAttribute("aria-expanded", "false");
  });
});

describe("stats that failed to load", () => {
  it("says so and loads the page again on request", () => {
    renderStats(teamGame(), { BASKETBALL: null });

    expect(headings()).toEqual(["H2 Stats"]);
    expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong");

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("says so once for a sport with several sections", () => {
    renderStats(teamGame({ sportType: SportType.FOOTBALL }), {
      FOOTBALL_OFFENSIVE: null,
      FOOTBALL_DEFENSIVE: null,
      FOOTBALL_SPECIAL_TEAMS: null,
    });

    expect(headings()).toEqual(["H2 Stats"]);
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: "Try again" })).toHaveLength(1);
    expect(screen.queryByText("No stats yet")).toBeNull();
  });

  it("keeps the sections that loaded beside the one that failed", () => {
    renderStats(teamGame({ sportType: SportType.BASEBALL }), {
      BASEBALL_BATTING: [rowOf(alice)],
      BASEBALL_PITCHING: null,
      BASEBALL_FIELDING: [],
    });

    expect(screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual([
      "Batting",
    ]);
    expect(screen.getAllByRole("alert")).toHaveLength(1);
  });

  it("stays for the rest of the visit when a retry finds no stats", () => {
    const { update } = renderStats(teamGame(), { BASKETBALL: null });

    update(teamGame(), { BASKETBALL: [] });
    update(teamGame({ canEnterResult: true }), { BASKETBALL: [] });

    expect(headings()).toEqual(["H2 Stats"]);
    expect(within(statsSection()!).getByText("No stats yet")).toBeInTheDocument();
  });

  it.each([
    ["the tables", [rowOf(alice)]],
    ["nothing at all", []],
  ])("moves focus to the named stats section when a retry brings %s", (_what, rows) => {
    const { update } = renderStats(teamGame({ sportType: SportType.BASEBALL }), {
      BASEBALL_BATTING: null,
    });
    screen.getByRole("button", { name: "Try again" }).focus();

    update(teamGame({ sportType: SportType.BASEBALL }), { BASEBALL_BATTING: rows });

    expect(screen.queryByRole("alert")).toBeNull();
    expect(statsSection()).toHaveFocus();
  });
});

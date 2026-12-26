import { GameStats } from "@/components/game/game-stats";
import { StatsStoreProvider } from "@/components/game/stats-grid/use-stats-store";
import type { GameDetailFragment } from "@/components/game/live/game-detail-client.generated";
import { GameStatus, SportType } from "@/graphql/enums.generated";
import type {
  GameParticipant_IndividualParticipant_Fragment,
  GuestParticipantFragment,
} from "@/graphql/game.generated";
import type { GameStatsSnapshot, StatCategoryKey, StatsRows } from "@/lib/stats/categories";
import type { GameUser_HiddenUser_Fragment } from "@/graphql/game.generated";
import type { UserRef } from "@/lib/types/game";
import messages from "../../../messages/en.json";
import { mockTeam, nothingAllowed, type MockTeam } from "../../../tests/fixtures/mock-data/games";
import { renderWithMessages } from "../../helpers/render-with-messages";
import { storeOf } from "../../helpers/sortable-stats-grid";
import { CATEGORY_KEYS, statFieldsOf } from "../../helpers/stat-fields";
import { unknownSport } from "../../helpers/unknown-sport";
import { fireEvent, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));

vi.mock("@/i18n/navigation", () => ({ useRouter: () => ({ refresh }) }));

function user(id: string, displayName: string): UserRef {
  return {
    __typename: "User",
    id,
    displayName,
    username: displayName.toLowerCase(),
    profilePicture: null,
  };
}

const alice = user("1", "Alice");
const bob = user("2", "Bob");
const carol = user("3", "Carol");
const hidden: GameUser_HiddenUser_Fragment = { __typename: "HiddenUser" };
const guest: GuestParticipantFragment = {
  __typename: "GuestParticipant",
  id: "4",
  displayName: "Gus Guest",
};

const NEEDS_ACCOUNTS =
  "Stats can be kept only for players with an account. Guests need an account first.";

const STAFF = { canEnterStats: true };
const SELF_REPORTER = { canEnterOwnStats: true };
const WATCHER = nothingAllowed;

type RowOfEveryCategory = {
  [K in StatCategoryKey]: (row: StatsRows<K>[number]) => void;
}[StatCategoryKey] extends (row: infer Row) => void
  ? Row
  : never;

function rowWith(player: UserRef, value: 1 | null) {
  const fields = CATEGORY_KEYS.flatMap(statFieldsOf).map((field) => [field, value]);
  return {
    ...Object.fromEntries(fields),
    id: `row-${player.id}`,
    user: player,
  } as RowOfEveryCategory;
}

const rowOf = (player: UserRef) => rowWith(player, 1);
const clearedRowOf = (player: UserRef) => rowWith(player, null);

function team(
  id: string,
  name: string,
  roster: MockTeam["roster"],
  guests: GuestParticipantFragment[] = [],
): MockTeam {
  return mockTeam({ id, name, roster, guests });
}

function teamGame(overrides: Partial<GameDetailFragment> = {}): GameDetailFragment {
  return {
    id: "1",
    sportType: SportType.BASKETBALL,
    gameStatus: GameStatus.COMPLETE,
    ...WATCHER,
    participants: {
      edges: [
        { node: team("10", "Home", [alice, hidden]) },
        { node: team("11", "Away", [bob]) },
      ],
    },
    ...overrides,
  } as GameDetailFragment;
}

function singlesGame(
  sides: GameParticipant_IndividualParticipant_Fragment["participant"][],
  overrides: Partial<GameDetailFragment> = {},
) {
  return teamGame({
    sportType: SportType.TENNIS,
    participants: {
      edges: sides.map((participant, index) => ({
        node: {
          __typename: "IndividualParticipant",
          id: String(10 + index),
          participant,
          score: null,
        },
      })),
    },
    ...overrides,
  });
}

function renderStats(
  game: GameDetailFragment,
  stats: GameStatsSnapshot,
  currentUserId: string | null = null,
) {
  const element = (shownGame: GameDetailFragment, shownStats: GameStatsSnapshot) => (
    <StatsStoreProvider value={storeOf(shownStats)}>
      <GameStats game={shownGame} currentUserId={currentUserId} />
    </StatsStoreProvider>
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
    .map((header) => header.querySelector("[translate=no]")?.textContent);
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
    renderStats(teamGame({ ...STAFF, participants: { edges: [] } }), { BASKETBALL: [] });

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

  it("counts hidden members, as the team card does", () => {
    renderStats(teamGame(), { BASKETBALL: [rowOf(alice)] });

    expect(trigger(/^Home/)).toHaveTextContent("2 members");
    expect(trigger(/^Away/)).toHaveTextContent("1 member");
  });

  it("puts the sides of a singles game together, former and hidden players included", () => {
    renderStats(singlesGame([alice, hidden, null]), { TENNIS: [rowOf(alice), rowOf(carol)] });

    expect(trigger(/^Players/)).toHaveTextContent("2 members");
    expect(grids()).toEqual(["Players: Alice"]);
  });

  it("does not count a guest in a singles game or give them a row", () => {
    renderStats(singlesGame([alice, guest]), { TENNIS: [rowOf(alice)] });

    expect(trigger(/^Players/)).toHaveTextContent("1 member");
    expect(grids()).toEqual(["Players: Alice"]);
  });

  it.each([
    ["hidden", hidden, "No stats yet"],
    ["guests", guest, NEEDS_ACCOUNTS],
  ])("has no group for a singles game whose sides are all %s", (_who, side, text) => {
    renderStats(singlesGame([side, side], STAFF), { TENNIS: [] });

    expect(within(statsSection()!).getByText(text)).toBeInTheDocument();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("shows nothing for a singles game between guests to someone who may not enter stats", () => {
    renderStats(singlesGame([guest, guest]), { TENNIS: [] });

    expect(statsSection()).toBeNull();
  });
});

describe("a team without rows", () => {
  const edges = [{ node: team("10", "Home", [], [guest]) }, { node: team("11", "Away", [alice]) }];

  it("tells someone who may enter stats that guests need an account", () => {
    renderStats(teamGame({ ...STAFF, participants: { edges } }), {});

    expect(grids()).toEqual([NEEDS_ACCOUNTS, "Away: Alice"]);
  });

  it.each([
    ["only their own", SELF_REPORTER],
    ["none", WATCHER],
  ])("says there are no stats yet to someone who may enter %s", (_what, answers) => {
    renderStats(teamGame({ ...answers, participants: { edges } }), { BASKETBALL: [rowOf(alice)] });

    expect(grids()).toEqual(["No stats yet", "Away: Alice"]);
  });

  it.each([
    ["nobody", []],
    ["only hidden players", [hidden]],
  ])("does not speak of guests on a team with %s", (_who, roster) => {
    const participants = { edges: [{ node: team("10", "Home", roster) }] };
    renderStats(teamGame({ ...STAFF, participants }), {});

    expect(grids()).toEqual(["No stats yet"]);
  });
});

describe("the rows someone who enters stats gets", () => {
  it("are all players of each team in every section, stats or not", () => {
    renderStats(teamGame({ sportType: SportType.BASEBALL, ...STAFF }), {});

    expect(grids()).toEqual(
      ["Batting", "Pitching", "Fielding"].flatMap((name) => [
        `${name} Home: Alice`,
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
  it.each([
    [SportType.BASKETBALL, "BASKETBALL"],
    [SportType.PICKLEBALL, "PICKLEBALL"],
    [SportType.TENNIS, "TENNIS"],
    [SportType.VOLLEYBALL, "VOLLEYBALL"],
  ] as const)("puts the teams of a %s game right under Stats", (sportType, category) => {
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
    const edges = [
      { node: team("10", "Home", [alice]) },
      { node: { ...team("11", "", [bob, carol]), name: null } },
    ];
    renderStats(teamGame({ ...STAFF, participants: { edges } }), {});

    expect(translateOf("Home")).toBe("no");
    expect(translateOf("Bob & Carol")).toBe("no");
  });

  it("are not the app's own words for a group", () => {
    const edges = [{ node: { ...team("10", "", []), name: null } }];
    renderStats(teamGame({ ...STAFF, participants: { edges } }), {});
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

  it.each([
    [true, "someone who may enter stats", GameStatus.SCHEDULED, STAFF],
    [true, "someone who may enter stats", GameStatus.IN_PROGRESS, STAFF],
    [true, "someone who may enter stats", GameStatus.COMPLETE, STAFF],
    [false, "someone who may enter stats", GameStatus.FINALIZED, STAFF],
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

    update(teamGame({ gameStatus: GameStatus.FINALIZED, ...STAFF }));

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
    update(teamGame({ gameStatus: GameStatus.FINALIZED }), { BASKETBALL: [] });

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

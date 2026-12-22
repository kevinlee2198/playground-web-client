import { GameStats } from "@/components/game/game-stats";
import type { GameDetailFragment } from "@/components/game/live/game-detail-client.generated";
import { GameStatus, SportType } from "@/graphql/enums.generated";
import type {
  GameParticipant_IndividualParticipant_Fragment,
  GuestParticipantFragment,
} from "@/graphql/game.generated";
import type { GameStatsSnapshot, StatCategoryKey, StatsRows } from "@/lib/stats/categories";
import type { HiddenUser, UserRef } from "@/lib/types/game";
import { gameViewerCan } from "../../helpers/game-viewer-can";
import { renderWithMessages } from "../../helpers/render-with-messages";
import { unknownSport } from "../../helpers/unknown-sport";
import { fireEvent, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { refresh, StubTable } = vi.hoisted(() => ({
  refresh: vi.fn(),
  StubTable: ({
    definition,
    teamName,
    rows,
  }: {
    definition: { category: string };
    teamName: string;
    rows: { user: { displayName: string } }[];
  }) => (
    <p>{`${definition.category} ${teamName}: ${rows.map((row) => row.user.displayName).join(", ")}`}</p>
  ),
}));

vi.mock("@/i18n/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("@/components/game/stats-table", () => ({ StatsTable: StubTable }));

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
const hidden: HiddenUser = { __typename: "HiddenUser" };
const guest: GuestParticipantFragment = {
  __typename: "GuestParticipant",
  id: "4",
  displayName: "Gus Guest",
};

const STAFF = gameViewerCan({ enterStats: true });
const SELF_REPORTER = gameViewerCan({ enterOwnStats: true });
const WATCHER = gameViewerCan();

type RowOfEveryCategory = {
  [K in StatCategoryKey]: (row: StatsRows<K>[number]) => void;
}[StatCategoryKey] extends (row: infer Row) => void
  ? Row
  : never;

function rowOf(player: UserRef) {
  return { id: `row-${player.id}`, user: player } as RowOfEveryCategory;
}

function teamGame(overrides: Partial<GameDetailFragment> = {}): GameDetailFragment {
  return {
    id: "1",
    sportType: SportType.BASKETBALL,
    gameStatus: GameStatus.COMPLETE,
    viewerCan: WATCHER,
    participants: {
      edges: [
        { node: { __typename: "TeamInstance", id: "10", name: "Home", roster: [alice, hidden] } },
        { node: { __typename: "TeamInstance", id: "11", name: "Away", roster: [bob] } },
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
          metadata: null,
        },
      })),
    },
    ...overrides,
  });
}

function renderStats(game: GameDetailFragment, stats: GameStatsSnapshot) {
  const view = renderWithMessages(<GameStats game={game} stats={stats} />);
  return {
    container: view.container,
    update: (nextGame: GameDetailFragment, nextStats: GameStatsSnapshot = stats) =>
      view.rerender(<GameStats game={nextGame} stats={nextStats} />),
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
  for (const button of screen.getAllByRole("button", { expanded: false })) fireEvent.click(button);
}

function tables(): string[] {
  openAll();
  return screen.getAllByText(/^[A-Z_]+ .*:/).map((table) => table.textContent);
}

beforeEach(() => {
  refresh.mockClear();
});

describe("when the stats section shows", () => {
  it.each(Object.values(GameStatus))("shows it for a %s game that has stats", (gameStatus) => {
    renderStats(teamGame({ gameStatus }), { BASKETBALL: [rowOf(alice)] });

    expect(statsSection()).toBeInTheDocument();
    expect(tables()).toEqual(["BASKETBALL Home: Alice", "BASKETBALL Away: "]);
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
  ])("shows it without stats to someone who may enter %s", (_what, viewerCan) => {
    renderStats(teamGame({ viewerCan }), { BASKETBALL: [] });

    expect(statsSection()).toBeInTheDocument();
    expect(trigger(/^Home/)).toBeInTheDocument();
  });

  it("shows nothing when the only stats belong to someone who is no longer in the game", () => {
    renderStats(teamGame(), { BASKETBALL: [rowOf(carol)] });

    expect(statsSection()).toBeNull();
  });

  it("says there are no stats yet when a game has no players to enter them for", () => {
    renderStats(teamGame({ viewerCan: STAFF, participants: { edges: [] } }), { BASKETBALL: [] });

    expect(within(statsSection()!).getByText("No stats yet")).toBeInTheDocument();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("shows nothing for a sport the app does not know, whoever looks", () => {
    renderStats(teamGame({ ...unknownSport, viewerCan: STAFF }), {});

    expect(statsSection()).toBeNull();
    expect(headings()).toEqual([]);
  });
});

describe("the groups of players", () => {
  it("puts each row under its team and leaves out players on no roster", () => {
    renderStats(teamGame(), { BASKETBALL: [rowOf(alice), rowOf(bob), rowOf(carol)] });

    expect(tables()).toEqual(["BASKETBALL Home: Alice", "BASKETBALL Away: Bob"]);
  });

  it("counts hidden members, as the team card does", () => {
    renderStats(teamGame(), { BASKETBALL: [rowOf(alice)] });

    expect(trigger(/^Home/)).toHaveTextContent("2 members");
    expect(trigger(/^Away/)).toHaveTextContent("1 member");
  });

  it("puts the sides of a singles game together, former and hidden players included", () => {
    renderStats(singlesGame([alice, hidden, null]), { TENNIS: [rowOf(alice), rowOf(carol)] });

    expect(trigger(/^Players/)).toHaveTextContent("2 members");
    expect(tables()).toEqual(["TENNIS Players: Alice"]);
  });

  it("does not count a guest in a singles game or give them a row", () => {
    renderStats(singlesGame([alice, guest]), { TENNIS: [rowOf(alice)] });

    expect(trigger(/^Players/)).toHaveTextContent("1 member");
    expect(tables()).toEqual(["TENNIS Players: Alice"]);
  });

  it.each([
    ["hidden", hidden],
    ["guests", guest],
  ])("has no group for a singles game whose sides are all %s", (_who, side) => {
    renderStats(singlesGame([side, side], { viewerCan: STAFF }), { TENNIS: [] });

    expect(within(statsSection()!).getByText("No stats yet")).toBeInTheDocument();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("shows nothing for a singles game between guests to someone who may not enter stats", () => {
    renderStats(singlesGame([guest, guest]), { TENNIS: [] });

    expect(statsSection()).toBeNull();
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
      expect(tables()).toEqual([`${category} Home: Alice`, `${category} Away: `]);
    },
  );

  it.each(
    SECTIONS.flatMap(([sportType, _category, all]) => [
      { sportType, all, who: "anyone's", viewerCan: STAFF },
      { sportType, all, who: "their own", viewerCan: SELF_REPORTER },
    ]),
  )(
    "shows all of a $sportType game, in order, to someone who may enter $who stats",
    ({ sportType, all, viewerCan }) => {
      renderStats(teamGame({ sportType, viewerCan }), {});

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
    expect(tables()[0]).toBe(`${category} Home: Alice`);
  });

  it("keeps each team's button inside its heading and ties it to what it opens", () => {
    renderStats(teamGame({ viewerCan: STAFF }), { BASKETBALL: [rowOf(alice)] });

    const button = within(screen.getByRole("heading", { name: /^Home/ })).getByRole("button");
    expect(button).toHaveAttribute("aria-expanded", "true");
    const panel = document.getElementById(button.getAttribute("aria-controls")!);
    expect(panel).toHaveTextContent("BASKETBALL Home: Alice");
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
  ])("starts as %s for %s in a %s game", (open, _who, gameStatus, viewerCan) => {
    renderStats(teamGame({ gameStatus, viewerCan }), stats);

    expect(trigger(/^Home/)).toHaveAttribute("aria-expanded", String(open));
    expect(trigger(/^Away/)).toHaveAttribute("aria-expanded", String(open));
  });

  it("opens when the right to enter stats arrives during the visit", () => {
    const { update } = renderStats(teamGame({ gameStatus: GameStatus.SCHEDULED }), stats);

    update(teamGame({ gameStatus: GameStatus.IN_PROGRESS, viewerCan: STAFF }));

    expect(trigger(/^Home/)).toHaveAttribute("aria-expanded", "true");
  });

  it("leaves closed what the person closed before the right arrived", () => {
    const { update } = renderStats(teamGame({ gameStatus: GameStatus.SCHEDULED }), stats);
    fireEvent.click(trigger(/^Home/));
    fireEvent.click(trigger(/^Home/));

    update(teamGame({ gameStatus: GameStatus.IN_PROGRESS, viewerCan: STAFF }));

    expect(trigger(/^Home/)).toHaveAttribute("aria-expanded", "false");
    expect(trigger(/^Away/)).toHaveAttribute("aria-expanded", "true");
  });

  it("leaves closed what the person closed when the right goes and comes back", () => {
    const { update } = renderStats(teamGame({ viewerCan: STAFF }), stats);
    fireEvent.click(trigger(/^Home/));

    update(teamGame());
    update(teamGame({ viewerCan: STAFF }));

    expect(trigger(/^Home/)).toHaveAttribute("aria-expanded", "false");
  });

  it("does not close anything when the result becomes final", () => {
    const { update } = renderStats(teamGame({ viewerCan: STAFF }), stats);

    update(teamGame({ gameStatus: GameStatus.FINALIZED, viewerCan: STAFF }));

    expect(trigger(/^Home/)).toHaveAttribute("aria-expanded", "true");
  });

  it("remembers the person's choice across a failed and repeated read", () => {
    const { update } = renderStats(teamGame({ viewerCan: STAFF }), stats);
    fireEvent.click(trigger(/^Home/));

    update(teamGame({ viewerCan: STAFF }), { BASKETBALL: null });
    update(teamGame({ viewerCan: STAFF }), stats);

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

  it("keeps the sections that loaded beside the one that failed", () => {
    renderStats(teamGame({ sportType: SportType.BASEBALL }), {
      BASEBALL_BATTING: [rowOf(alice)],
      BASEBALL_PITCHING: null,
      BASEBALL_FIELDING: [],
    });

    expect(screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual([
      "Batting",
      "Pitching",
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

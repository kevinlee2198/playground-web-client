import { GameStats } from "@/components/game/game-stats";
import type { GameDetailFragment } from "@/components/game/live/game-detail-client.generated";
import type { GameUserFragment } from "@/graphql/game.generated";
import type { HiddenUser, UserRef } from "@/lib/types/game";
import { GameStatus, SportType } from "@/graphql/enums.generated";
import type { BasketballStatsRowFragment } from "@/lib/stats/basketball.generated";
import type { StatsNode } from "@/lib/types/stats/base";
import type { TennisStatsRowFragment } from "@/lib/stats/tennis.generated";
import { gameViewerCan } from "../../helpers/game-viewer-can";
import { fireEvent, render, screen } from "@testing-library/react";
import type { ComponentProps } from "react";
import { describe, expect, it, vi } from "vitest";

const { StubTable, receivedStats, refresh } = vi.hoisted(() => {
  const receivedStats: unknown[] = [];
  return {
    receivedStats,
    refresh: vi.fn(),
    StubTable: ({
      category,
      teamName,
      stats,
      availableUsers,
    }: {
      category: { definition: { namespace: string } };
      teamName: string;
      stats: { node: { user: { displayName?: string } } }[];
      availableUsers: { displayName?: string }[];
    }) => {
      receivedStats.push(stats);
      return (
        <div
          data-testid={`table-${teamName}`}
          data-namespace={category.definition.namespace}
          data-rows={stats.map((s) => s.node.user.displayName ?? "?").join(",")}
          data-users={availableUsers.map((u) => u.displayName ?? "?").join(",")}
        />
      );
    },
  };
});

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string, values?: { count?: number }) =>
    values?.count === undefined ? key : `${key}:${values.count}`,
  useFormatter: () => ({ number: (n: number) => String(n) }),
}));

vi.mock("@/i18n/navigation", () => ({ useRouter: () => ({ refresh }) }));

vi.mock("@/components/game/stats-table", () => ({
  StatsTable: StubTable,
}));

function user(id: string, displayName: string): UserRef {
  return {
    __typename: "User",
    id,
    displayName,
    username: displayName.toLowerCase(),
    profilePicture: null,
  };
}

const hidden: HiddenUser = { __typename: "HiddenUser" };

function tennisRow(id: string, u: GameUserFragment) {
  return { node: { id, user: u } } as { node: TennisStatsRowFragment };
}

function basketballRow(id: string, u: GameUserFragment) {
  return { node: { id, user: u } } as { node: BasketballStatsRowFragment };
}

describe("GameStats", () => {
  it.each(["SCHEDULED", "CANCELLED"])("renders nothing for %s", (status) => {
    const game = {
      sportType: SportType.BASKETBALL,
      gameStatus: status,
      viewerGameRole: null,
      viewerCan: gameViewerCan(),
      participants: { edges: [] },
    } as unknown as GameDetailFragment;

    const { container } = render(<GameStats game={game} currentUserId="7" />);

    expect(container.firstChild).toBeNull();
  });

  describe("default open state", () => {
    function renderComplete(viewerCan: ReturnType<typeof gameViewerCan>) {
      const game = {
        id: "1",
        sportType: SportType.BASKETBALL,
        gameStatus: GameStatus.COMPLETE,
        viewerGameRole: null,
        viewerCan,
        participants: {
          edges: [
            {
              node: {
                __typename: "TeamInstance",
                id: "10",
                name: "Team Alpha",
                roster: [],
              },
            },
          ],
        },
      } as unknown as GameDetailFragment;

      return render(
        <GameStats game={game} basketballStats={[]} currentUserId="7" />,
      );
    }

    it("opens sections by default when enterStats on a COMPLETE game", () => {
      renderComplete(gameViewerCan({ enterStats: true }));

      expect(screen.getByRole("button", { expanded: true })).toBeInTheDocument();
    });

    it("keeps sections closed for enterOwnStats only", () => {
      renderComplete(gameViewerCan({ enterOwnStats: true }));

      expect(screen.getByRole("button", { expanded: false })).toBeInTheDocument();
      expect(screen.queryByRole("button", { expanded: true })).toBeNull();
    });
  });

  it("groups a singles game's player without failing on a former-player side", () => {
    const game = {
      id: "1",
      sportType: SportType.TENNIS,
      gameStatus: GameStatus.COMPLETE,
      viewerGameRole: null,
      viewerCan: gameViewerCan({ enterStats: true }),
      participants: {
        edges: [
          {
            node: {
              __typename: "IndividualParticipant",
              id: "10",
              participant: {
                __typename: "User",
                id: "7",
                displayName: "Alice",
                username: "alice",
                profilePicture: null,
              },
              metadata: null,
            },
          },
          {
            node: {
              __typename: "IndividualParticipant",
              id: "11",
              participant: null,
              metadata: null,
            },
          },
        ],
      },
    } as unknown as GameDetailFragment;

    render(<GameStats game={game} tennisStats={[]} currentUserId="7" />);

    expect(
      screen.getByRole("button", { name: /game\.stats\.title/ }),
    ).toBeInTheDocument();
  });

  it("keeps only the rows of a singles game's User sides", () => {
    const game = {
      id: "1",
      sportType: SportType.TENNIS,
      gameStatus: GameStatus.COMPLETE,
      viewerGameRole: null,
      viewerCan: gameViewerCan({ enterStats: true }),
      participants: {
        edges: [
          {
            node: {
              __typename: "IndividualParticipant",
              id: "10",
              participant: user("7", "Alice"),
              metadata: null,
            },
          },
          {
            node: {
              __typename: "IndividualParticipant",
              id: "11",
              participant: hidden,
              metadata: null,
            },
          },
          {
            node: {
              __typename: "IndividualParticipant",
              id: "12",
              participant: null,
              metadata: null,
            },
          },
        ],
      },
    } as unknown as GameDetailFragment;

    render(
      <GameStats
        game={game}
        tennisStats={[
          tennisRow("1", user("7", "Alice")),
          tennisRow("2", user("9", "Carol")),
          tennisRow("3", hidden),
        ]}
        currentUserId="7"
      />,
    );

    const table = screen.getByTestId(/^table-/);
    expect(table).toHaveAttribute("data-rows", "Alice");
    expect(table).toHaveAttribute("data-users", "Alice");
  });

  it("groups a team's rows by its User members and leaves hidden members out of the table's users", () => {
    render(
      <GameStats
        game={homeAwayGame()}
        basketballStats={[
          basketballRow("101", user("1", "Alice")),
          basketballRow("102", user("2", "Bob")),
          basketballRow("103", user("3", "Carol")),
          basketballRow("104", hidden),
        ]}
        currentUserId="7"
      />,
    );

    const home = screen.getByTestId("table-Home");
    expect(home).toHaveAttribute("data-rows", "Alice");
    expect(home).toHaveAttribute("data-users", "Alice");
    expect(screen.getByTestId("table-Away")).toHaveAttribute("data-rows", "Bob");
  });

  it("passes a singles game's rows on unchanged when none is dropped", () => {
    const game = singlesGame([user("7", "Alice"), user("8", "Bob")]);
    const tennisStats = [tennisRow("1", user("7", "Alice")), tennisRow("2", user("8", "Bob"))];

    render(<GameStats game={game} tennisStats={tennisStats} currentUserId="7" />);

    expect(receivedStats.at(-1)).toBe(tennisStats);
  });

  it("counts hidden members in a team's stats header, as the team card does", () => {
    render(
      <GameStats
        game={homeAwayGame()}
        basketballStats={[basketballRow("101", user("1", "Alice")), basketballRow("102", user("2", "Bob"))]}
        currentUserId="7"
      />,
    );

    expect(screen.getByText("Home").closest("button")).toHaveTextContent("memberCount:2");
    expect(screen.getByText("Away").closest("button")).toHaveTextContent("memberCount:1");
  });

  it("counts a hidden side in a singles game's stats header", () => {
    const game = singlesGame([user("7", "Alice"), hidden]);

    render(
      <GameStats game={game} tennisStats={[tennisRow("1", user("7", "Alice"))]} currentUserId="7" />,
    );

    expect(screen.getByText("game.stats.title").closest("button")).toHaveTextContent(
      "memberCount:2",
    );
  });

  it("shows no stats group for a singles game whose sides are all hidden", () => {
    render(
      <GameStats game={singlesGame([hidden, hidden])} tennisStats={[]} currentUserId="7" />,
    );

    expect(screen.queryByTestId(/^table-/)).toBeNull();
    expect(screen.queryByText(/memberCount/)).toBeNull();
    expect(screen.queryByRole("group")).toBeNull();
  });
});

describe("GameStats sport tables", () => {
  function oneRow<T extends StatsNode<GameUserFragment>>(): { node: T }[] {
    return [{ node: { id: "1", user: user("1", "Alice") } as T }];
  }

  function renderSport(sportType: SportType, overrides: Partial<ComponentProps<typeof GameStats>> = {}) {
    render(
      <GameStats
        game={{ ...homeAwayGame(), sportType }}
        basketballStats={oneRow()}
        pickleballStats={oneRow()}
        tennisStats={oneRow()}
        volleyballStats={oneRow()}
        baseballBattingStats={oneRow()}
        baseballPitchingStats={oneRow()}
        baseballFieldingStats={oneRow()}
        footballOffensiveStats={oneRow()}
        footballDefensiveStats={oneRow()}
        footballSpecialTeamsStats={oneRow()}
        currentUserId="7"
        {...overrides}
      />,
    );
  }

  function namespaces(): string[] {
    return screen
      .getAllByTestId(/^table-/)
      .map((table) => table.getAttribute("data-namespace") ?? "");
  }

  function headings(): string[] {
    return screen.queryAllByRole("heading").map((heading) => heading.textContent);
  }

  it.each([
    [SportType.BASKETBALL, "game.stats.basketball"],
    [SportType.PICKLEBALL, "game.stats.pickleball"],
    [SportType.TENNIS, "game.stats.tennis"],
    [SportType.VOLLEYBALL, "game.stats.volleyball"],
  ])("renders each team of a %s game with that sport's definition", (sportType, namespace) => {
    renderSport(sportType);

    expect(headings()).toEqual([]);
    expect(namespaces()).toEqual([namespace, namespace]);
  });

  it("renders a baseball game's sections in order, skipping one without rows", () => {
    renderSport(SportType.BASEBALL, { baseballPitchingStats: [] });

    expect(headings()).toEqual([
      "game.stats.baseball.sections.batting",
      "game.stats.baseball.sections.fielding",
    ]);
    expect(namespaces()).toEqual([
      "game.stats.baseball.batting",
      "game.stats.baseball.batting",
      "game.stats.baseball.fielding",
      "game.stats.baseball.fielding",
    ]);
  });

  it("renders a football game's sections in order", () => {
    renderSport(SportType.FOOTBALL);

    expect(headings()).toEqual([
      "game.stats.football.sections.offensive",
      "game.stats.football.sections.defensive",
      "game.stats.football.sections.specialTeams",
    ]);
    expect(namespaces()).toEqual([
      "game.stats.football.offensive",
      "game.stats.football.offensive",
      "game.stats.football.defensive",
      "game.stats.football.defensive",
      "game.stats.football.specialTeams",
      "game.stats.football.specialTeams",
    ]);
  });

  it.each([
    [SportType.BASKETBALL, "basketballStats"],
    [SportType.PICKLEBALL, "pickleballStats"],
    [SportType.TENNIS, "tennisStats"],
    [SportType.VOLLEYBALL, "volleyballStats"],
  ])("says the stats of a %s game did not load, and loads the page again on request", (sportType, field) => {
    refresh.mockClear();
    renderSport(sportType, { [field]: null });

    expect(headings()).toEqual(["game.stats.title"]);
    expect(screen.getByRole("alert")).toHaveTextContent("loadError");
    expect(screen.queryByTestId(/^table-/)).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "retry" }));

    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("moves focus to the stats area when a retry replaces the button with the tables", () => {
    const { rerender } = render(
      <GameStats game={homeAwayGame()} basketballStats={null} currentUserId="7" />,
    );
    screen.getByRole("button", { name: "retry" }).focus();

    rerender(
      <GameStats
        game={homeAwayGame()}
        basketballStats={[basketballRow("101", user("1", "Alice"))]}
        currentUserId="7"
      />,
    );

    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByRole("group", { name: "game.stats.title" })).toHaveFocus();
  });

  it("keeps the sections of a baseball game that loaded beside the one that failed", () => {
    renderSport(SportType.BASEBALL, { baseballPitchingStats: null, baseballFieldingStats: [] });

    expect(headings()).toEqual([
      "game.stats.baseball.sections.batting",
      "game.stats.baseball.sections.pitching",
    ]);
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(namespaces()).toEqual(["game.stats.baseball.batting", "game.stats.baseball.batting"]);
  });

  it.each([
    [SportType.BASEBALL, []],
    [SportType.FOOTBALL, []],
    [SportType.BASEBALL, undefined],
    [SportType.FOOTBALL, undefined],
  ])("shows nothing for a %s game whose stats are %j", (sportType, stats) => {
    const { container } = render(
      <GameStats
        game={{ ...homeAwayGame(), sportType }}
        baseballBattingStats={stats}
        baseballPitchingStats={stats}
        baseballFieldingStats={stats}
        footballOffensiveStats={stats}
        footballDefensiveStats={stats}
        footballSpecialTeamsStats={stats}
        currentUserId={null}
      />,
    );

    expect(container).toBeEmptyDOMElement();
  });

  it("says so for each section of a football game that failed", () => {
    renderSport(SportType.FOOTBALL, {
      footballOffensiveStats: null,
      footballDefensiveStats: null,
      footballSpecialTeamsStats: null,
    });

    expect(headings()).toHaveLength(3);
    expect(screen.getAllByRole("alert")).toHaveLength(3);
  });
});

function singlesGame(sides: GameUserFragment[]): GameDetailFragment {
  return {
    id: "1",
    sportType: SportType.TENNIS,
    gameStatus: GameStatus.COMPLETE,
    viewerGameRole: null,
    viewerCan: gameViewerCan({ enterStats: true }),
    participants: {
      edges: sides.map((participant, index) => ({
        node: { __typename: "IndividualParticipant", id: String(10 + index), participant, metadata: null },
      })),
    },
  } as unknown as GameDetailFragment;
}

function homeAwayGame(): GameDetailFragment {
  return {
    id: "1",
    sportType: SportType.BASKETBALL,
    gameStatus: GameStatus.COMPLETE,
    viewerGameRole: null,
    viewerCan: gameViewerCan({ enterStats: true }),
    participants: {
      edges: [
        { node: { __typename: "TeamInstance", id: "10", name: "Home", roster: [user("1", "Alice"), hidden] } },
        { node: { __typename: "TeamInstance", id: "11", name: "Away", roster: [user("2", "Bob")] } },
      ],
    },
  } as unknown as GameDetailFragment;
}

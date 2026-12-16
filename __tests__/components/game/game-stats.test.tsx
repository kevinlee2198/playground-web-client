import { GameStats } from "@/components/game/game-stats";
import { GameStatus, SportType } from "@/lib/constants";
import type {
  GameDetail,
  GameUser,
  HiddenUser,
  UserRef,
} from "@/lib/types/game";
import type { BasketballStatsNode } from "@/lib/types/stats/basketball";
import type { TennisStatsNode } from "@/lib/types/stats/tennis";
import { gameViewerCan } from "../../helpers/game-viewer-can";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const { StubTable, receivedStats } = vi.hoisted(() => {
  const receivedStats: unknown[] = [];
  return {
    receivedStats,
    StubTable: ({
      teamName,
      stats,
      availableUsers,
    }: {
      teamName: string;
      stats: { node: { user: { displayName?: string } } }[];
      availableUsers: { displayName?: string }[];
    }) => {
      receivedStats.push(stats);
      return (
        <div
          data-testid={`table-${teamName}`}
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

vi.mock("@/components/game/tennis-stats-table", () => ({
  TennisStatsTable: StubTable,
}));

vi.mock("@/components/game/basketball-stats-table", () => ({
  BasketballStatsTable: StubTable,
}));

function user(id: number, displayName: string): UserRef {
  return {
    __typename: "User",
    id,
    displayName,
    username: displayName.toLowerCase(),
    profilePicture: null,
  };
}

const hidden: HiddenUser = { __typename: "HiddenUser" };

function tennisRow(id: number, u: GameUser) {
  return { node: { id, user: u } } as { node: TennisStatsNode<GameUser> };
}

function basketballRow(id: number, u: GameUser) {
  return { node: { id, user: u } } as { node: BasketballStatsNode<GameUser> };
}

describe("GameStats", () => {
  it.each(["SCHEDULED", "CANCELLED"])("renders nothing for %s", (status) => {
    const game = {
      sportType: SportType.BASKETBALL,
      gameStatus: status,
      viewerGameRole: null,
      viewerCan: gameViewerCan(),
      participants: { edges: [] },
    } as unknown as GameDetail;

    const { container } = render(<GameStats game={game} currentUserId={7} />);

    expect(container.firstChild).toBeNull();
  });

  describe("default open state", () => {
    function renderComplete(viewerCan: ReturnType<typeof gameViewerCan>) {
      const game = {
        id: 1,
        sportType: SportType.BASKETBALL,
        gameStatus: GameStatus.COMPLETE,
        viewerGameRole: null,
        viewerCan,
        participants: {
          edges: [
            {
              node: {
                __typename: "TeamInstance",
                id: 10,
                name: "Team Alpha",
                roster: [],
              },
            },
          ],
        },
      } as unknown as GameDetail;

      return render(
        <GameStats game={game} basketballStats={[]} currentUserId={7} />,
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
      id: 1,
      sportType: SportType.TENNIS,
      gameStatus: GameStatus.COMPLETE,
      viewerGameRole: null,
      viewerCan: gameViewerCan({ enterStats: true }),
      participants: {
        edges: [
          {
            node: {
              __typename: "IndividualParticipant",
              id: 10,
              participant: {
                __typename: "User",
                id: 7,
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
              id: 11,
              participant: null,
              metadata: null,
            },
          },
        ],
      },
    } as unknown as GameDetail;

    render(<GameStats game={game} tennisStats={[]} currentUserId={7} />);

    expect(
      screen.getByRole("button", { name: /game\.stats\.title/ }),
    ).toBeInTheDocument();
  });

  it("keeps only the rows of a singles game's User sides", () => {
    const game = {
      id: 1,
      sportType: SportType.TENNIS,
      gameStatus: GameStatus.COMPLETE,
      viewerGameRole: null,
      viewerCan: gameViewerCan({ enterStats: true }),
      participants: {
        edges: [
          {
            node: {
              __typename: "IndividualParticipant",
              id: 10,
              participant: user(7, "Alice"),
              metadata: null,
            },
          },
          {
            node: {
              __typename: "IndividualParticipant",
              id: 11,
              participant: hidden,
              metadata: null,
            },
          },
          {
            node: {
              __typename: "IndividualParticipant",
              id: 12,
              participant: null,
              metadata: null,
            },
          },
        ],
      },
    } as unknown as GameDetail;

    render(
      <GameStats
        game={game}
        tennisStats={[
          tennisRow(1, user(7, "Alice")),
          tennisRow(2, user(9, "Carol")),
          tennisRow(3, hidden),
        ]}
        currentUserId={7}
      />,
    );

    const table = screen.getByTestId(/^table-/);
    expect(table).toHaveAttribute("data-rows", "Alice");
    expect(table).toHaveAttribute("data-users", "Alice");
  });

  it("groups a team's rows by its User members and leaves hidden members out of the table's users", () => {
    const game = {
      id: 1,
      sportType: SportType.BASKETBALL,
      gameStatus: GameStatus.COMPLETE,
      viewerGameRole: null,
      viewerCan: gameViewerCan({ enterStats: true }),
      participants: {
        edges: [
          {
            node: {
              __typename: "TeamInstance",
              id: 10,
              name: "Home",
              roster: [user(1, "Alice"), hidden],
            },
          },
          {
            node: {
              __typename: "TeamInstance",
              id: 11,
              name: "Away",
              roster: [user(2, "Bob")],
            },
          },
        ],
      },
    } as unknown as GameDetail;

    render(
      <GameStats
        game={game}
        basketballStats={[
          basketballRow(101, user(1, "Alice")),
          basketballRow(102, user(2, "Bob")),
          basketballRow(103, user(3, "Carol")),
          basketballRow(104, hidden),
        ]}
        currentUserId={7}
      />,
    );

    const home = screen.getByTestId("table-Home");
    expect(home).toHaveAttribute("data-rows", "Alice");
    expect(home).toHaveAttribute("data-users", "Alice");
    expect(screen.getByTestId("table-Away")).toHaveAttribute("data-rows", "Bob");
  });

  it("passes a singles game's rows on unchanged when none is dropped", () => {
    const game = singlesGame([user(7, "Alice"), user(8, "Bob")]);
    const tennisStats = [tennisRow(1, user(7, "Alice")), tennisRow(2, user(8, "Bob"))];

    render(<GameStats game={game} tennisStats={tennisStats} currentUserId={7} />);

    expect(receivedStats.at(-1)).toBe(tennisStats);
  });

  it("counts hidden members in a team's stats header, as the team card does", () => {
    const game = {
      id: 1,
      sportType: SportType.BASKETBALL,
      gameStatus: GameStatus.COMPLETE,
      viewerGameRole: null,
      viewerCan: gameViewerCan({ enterStats: true }),
      participants: {
        edges: [
          { node: { __typename: "TeamInstance", id: 10, name: "Home", roster: [user(1, "Alice"), hidden] } },
          { node: { __typename: "TeamInstance", id: 11, name: "Away", roster: [user(2, "Bob")] } },
        ],
      },
    } as unknown as GameDetail;

    render(
      <GameStats
        game={game}
        basketballStats={[basketballRow(101, user(1, "Alice")), basketballRow(102, user(2, "Bob"))]}
        currentUserId={7}
      />,
    );

    expect(screen.getByText("Home").closest("button")).toHaveTextContent("memberCount:2");
    expect(screen.getByText("Away").closest("button")).toHaveTextContent("memberCount:1");
  });

  it("counts a hidden side in a singles game's stats header", () => {
    const game = singlesGame([user(7, "Alice"), hidden]);

    render(
      <GameStats game={game} tennisStats={[tennisRow(1, user(7, "Alice"))]} currentUserId={7} />,
    );

    expect(screen.getByText("game.stats.title").closest("button")).toHaveTextContent(
      "memberCount:2",
    );
  });
});

function singlesGame(sides: GameUser[]): GameDetail {
  return {
    id: 1,
    sportType: SportType.TENNIS,
    gameStatus: GameStatus.COMPLETE,
    viewerGameRole: null,
    viewerCan: gameViewerCan({ enterStats: true }),
    participants: {
      edges: sides.map((participant, index) => ({
        node: { __typename: "IndividualParticipant", id: 10 + index, participant, metadata: null },
      })),
    },
  } as unknown as GameDetail;
}

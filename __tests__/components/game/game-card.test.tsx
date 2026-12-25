import { screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockDateTime } = vi.hoisted(() => ({
  mockDateTime: vi.fn((_date: Date, opts?: Intl.DateTimeFormatOptions) => {
    if (opts?.weekday) return "Wednesday, Mar 11, 2026";
    if (opts?.year && opts.hour) return "Mar 10, 2026, 07:00 PM";
    if (opts?.year) return "Mar 11, 2026";
    if (opts?.month) return "Mar 10";
    return "07:00 PM";
  }),
}));

vi.mock("@/i18n/navigation", () => ({
  Link: ({
    children,
    href,
    ...props
  }: {
    children: ReactNode;
    href: string;
    [key: string]: unknown;
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock("next-intl", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next-intl")>()),
  useFormatter: () => ({
    dateTime: mockDateTime,
    relativeTime: () => "2 days ago",
  }),
  useNow: () => new Date("2026-03-12T19:00:00Z"),
}));

import { GameCard } from "@/components/game/game-card";
import { GameStatus, GameVisibility, SportType } from "@/graphql/enums.generated";
import { SportFormat } from "@/lib/constants";
import { mockTeam, pointsScore } from "../../../tests/fixtures/mock-data/games";
import { basketballGameCard } from "../../helpers/basketball-game-card";
import { renderWithMessages } from "../../helpers/render-with-messages";
import { unknownScoreSides, unknownSport } from "../../helpers/unknown-sport";

describe("GameCard", () => {
  beforeEach(() => {
    mockDateTime.mockClear();
  });

  it("renders a completed game with Final status, and scores", () => {
    renderWithMessages(<GameCard game={basketballGameCard()} />);
    expect(screen.getByText("Final")).toBeInTheDocument();
    expect(screen.getByText("45")).toBeInTheDocument();
    expect(screen.getByText("38")).toBeInTheDocument();
    expect(screen.getByText("Team Alpha")).toBeInTheDocument();
    expect(screen.getByText("Team Beta")).toBeInTheDocument();
  });

  it.each([
    [GameStatus.COMPLETE, 0],
    [GameStatus.FINALIZED, 1],
  ])("says Final once for a %s game, and Confirmed %i times", (gameStatus, marks) => {
    renderWithMessages(<GameCard game={basketballGameCard({ gameStatus })} />);
    const status = screen.getByRole("img", { name: "Game finished, final score" });
    expect(status).toHaveTextContent(/^Final$/);
    expect(within(status).queryByRole("img")).not.toBeInTheDocument();
    expect(screen.queryAllByRole("img", { name: "Confirmed" })).toHaveLength(marks);
  });

  it("shows no status text or label for a status it does not know", () => {
    renderWithMessages(
      <GameCard game={basketballGameCard({ gameStatus: "POSTPONED" as GameStatus })} />,
    );
    expect(screen.getByText("Team Alpha")).toBeInTheDocument();
    expect(screen.queryByText(/POSTPONED/)).not.toBeInTheDocument();
    expect(document.querySelector("[aria-label]")).toBeNull();
  });

  it("shows only the lock for a visibility it does not know", () => {
    const { container } = renderWithMessages(
      <GameCard game={basketballGameCard({ visibility: "SECRET" as GameVisibility })} />,
    );
    expect(container.querySelector(".lucide-lock")).toBeInTheDocument();
    expect(screen.queryByText(/SECRET/)).not.toBeInTheDocument();
  });

  describe("with a sport it does not know", () => {
    it.each([GameStatus.SCHEDULED, GameStatus.IN_PROGRESS, GameStatus.COMPLETE])(
      "shows a %s game's matchup on the neutral surface",
      (gameStatus) => {
        const { container } = renderWithMessages(
          <GameCard
            game={basketballGameCard({
              ...unknownSport,
              gameStatus,
              participants: unknownScoreSides,
            })}
          />,
        );
        expect(screen.getByText("Team Alpha vs Team Beta")).toBeInTheDocument();
        expect(container.querySelector("article")).toHaveClass("bg-card");
        expect(container.innerHTML).not.toMatch(/CRICKET|sports\.|undefined|-sport-/);
      },
    );

    it("shows a score of a kind it knows", () => {
      renderWithMessages(<GameCard game={basketballGameCard(unknownSport)} />);
      expect(screen.getByText("45")).toBeInTheDocument();
      expect(screen.getByText("38")).toBeInTheDocument();
    });

    it("has a title without a matchup", () => {
      renderWithMessages(
        <GameCard game={basketballGameCard({ ...unknownSport, participants: { edges: [] } })} />,
      );
      expect(screen.getByText("Game Details")).toBeInTheDocument();
    });

    it("leaves the other games of a list as they are", () => {
      renderWithMessages(
        <>
          <GameCard game={basketballGameCard({ ...unknownSport, id: "1" })} />
          <GameCard game={basketballGameCard({ id: "2" })} />
        </>,
      );
      expect(screen.getAllByRole("link")).toHaveLength(2);
      expect(screen.getByText("Basketball · 5v5")).toBeInTheDocument();
    });
  });

  it("names the sport alone when it does not know the format", () => {
    renderWithMessages(
      <GameCard
        game={basketballGameCard({
          metadata: {
            __typename: "BasketballGameMetadata",
            basketballFormat: "SEVEN_ON_SEVEN" as never,
            periods: 4,
          },
        })}
      />,
    );
    expect(screen.getByText("Basketball")).toBeInTheDocument();
  });

  it("shows relative date for recently completed games", () => {
    renderWithMessages(<GameCard game={basketballGameCard()} />);
    expect(screen.getByText("2 days ago")).toBeInTheDocument();
  });

  it("shows a date-only game's calendar day, not a relative time", () => {
    const { container } = renderWithMessages(
      <GameCard
        game={basketballGameCard({ startDay: "2026-03-11", startDate: "2026-03-11T05:00:00Z" })}
      />,
    );
    expect(screen.queryByText("2 days ago")).not.toBeInTheDocument();
    expect(screen.getByText("Mar 11, 2026")).toBeInTheDocument();
    expect(container.querySelector('time[datetime="2026-03-11"]')).toHaveTextContent(
      "Mar 11, 2026",
    );
    expect(mockDateTime).toHaveBeenCalledWith(
      new Date("2026-03-11T00:00:00.000Z"),
      expect.objectContaining({ timeZone: "UTC" }),
    );
  });

  it("keeps the relative time for a recent timed game, inside a time element", () => {
    const { container } = renderWithMessages(<GameCard game={basketballGameCard()} />);
    expect(container.querySelector('time[datetime="2026-03-10T19:00:00Z"]')).toHaveTextContent(
      "2 days ago",
    );
  });

  it("wraps an upcoming game's date in a time element", () => {
    const { container } = renderWithMessages(
      <GameCard game={basketballGameCard({ gameStatus: GameStatus.SCHEDULED })} />,
    );
    expect(container.querySelector('time[datetime="2026-03-10T19:00:00Z"]')).toHaveTextContent(
      "Mar 10 · 07:00 PM",
    );
  });

  const sides = (scoreA: number | null, scoreB: number | null) => ({
    edges: [
      { node: mockTeam({ id: "1", name: "Team Alpha", score: scoreA === null ? null : pointsScore(scoreA) }) },
      { node: mockTeam({ id: "2", name: "Team Beta", score: scoreB === null ? null : pointsScore(scoreB) }) },
    ],
  });

  it.each([
    ["one side has", 45],
    ["both sides have", null],
  ])("shows only the matchup of a complete game when %s no score", (_who, scoreA) => {
    renderWithMessages(<GameCard game={basketballGameCard({ participants: sides(scoreA, null) })} />);
    expect(screen.getByText("Team Alpha vs Team Beta")).toBeInTheDocument();
    expect(screen.queryByText(/^(45|0|Winner|Tie|No score recorded)$/)).not.toBeInTheDocument();
  });

  it.each([
    [GameStatus.COMPLETE, 45, "Winner"],
    [GameStatus.COMPLETE, 38, "Tie"],
    [GameStatus.IN_PROGRESS, 38, undefined],
    [GameStatus.FORFEITED, 45, undefined],
  ])("of a %s game with %i to 38 says %s", (gameStatus, scoreA, result) => {
    renderWithMessages(
      <GameCard game={basketballGameCard({ gameStatus, participants: sides(scoreA, 38) })} />,
    );
    expect(screen.queryByText(/^(Winner|Tie)$/)?.textContent).toBe(result);
  });

  it("renders a live game with Live pill and breathing dot", () => {
    renderWithMessages(<GameCard game={basketballGameCard({ gameStatus: GameStatus.IN_PROGRESS })} />);
    expect(screen.getByText("Live")).toBeInTheDocument();
    expect(screen.getByTestId("breathing-dot")).toBeInTheDocument();
  });

  it("adds aria-live to score block for live games", () => {
    const { container } = renderWithMessages(<GameCard game={basketballGameCard({ gameStatus: GameStatus.IN_PROGRESS })} />);
    const liveRegion = container.querySelector("[aria-live='polite']");
    expect(liveRegion).toBeInTheDocument();
    expect(liveRegion).toHaveAttribute("aria-atomic", "true");
  });

  it("renders an upcoming game with date prominently and no score block", () => {
    const upcoming = basketballGameCard({
      gameStatus: GameStatus.SCHEDULED,
      participants: {
        edges: [
          {
            node: {
              __typename: "TeamInstance",
              id: "1",
              name: "Team Alpha",
              roster: [], guests: [],
              score: null,
            },
          },
          {
            node: {
              __typename: "TeamInstance",
              id: "2",
              name: "Team Beta",
              roster: [], guests: [],
              score: null,
            },
          },
        ],
      },
    });
    renderWithMessages(<GameCard game={upcoming} />);
    expect(screen.getByText("Team Alpha vs Team Beta")).toBeInTheDocument();
    expect(screen.getByText("Mar 10 · 07:00 PM")).toBeInTheDocument();
    expect(
      screen.getByLabelText("Game not yet started, Mar 10 · 07:00 PM"),
    ).toBeInTheDocument();
    expect(screen.queryByText("45")).not.toBeInTheDocument();
  });

  it("renders sport chip with visible sport and format label", () => {
    renderWithMessages(<GameCard game={basketballGameCard()} />);
    expect(screen.getByText("Basketball · 5v5")).toBeInTheDocument();
  });

  it("drops chip text when the headline is the sport+format fallback", () => {
    renderWithMessages(
      <GameCard
        game={basketballGameCard({
          gameStatus: GameStatus.SCHEDULED,
          participants: { edges: [] },
        })}
      />,
    );
    const label = screen.getAllByText("Basketball · 5v5");
    expect(label).toHaveLength(1);
    expect(label[0].tagName).toBe("P");
  });

  it("links to game detail page", () => {
    renderWithMessages(<GameCard game={basketballGameCard()} />);
    const link = screen.getByRole("link");
    expect(link).toHaveAttribute("href", "/game/1");
  });

  it("shows location in meta row for completed games", () => {
    renderWithMessages(<GameCard game={basketballGameCard()} />);
    expect(screen.getByText("Los Angeles, CA")).toBeInTheDocument();
  });

  it("applies the sport wash to the card", () => {
    const { container } = renderWithMessages(<GameCard game={basketballGameCard()} />);
    const card = container.querySelector("article");
    expect(card?.className).toContain("from-sport-basketball");
  });

  it("names a singles side with no participant as a former player", () => {
    const game = basketballGameCard({
      gameStatus: GameStatus.SCHEDULED,
      sportType: SportType.TENNIS,
      metadata: {
        __typename: "TennisGameMetadata",
        tennisFormat: SportFormat.SINGLES,
        tennisBestOf: 3,
        tiebreakFinalSet: true,
      },
      participants: {
        edges: [
          {
            node: {
              __typename: "IndividualParticipant",
              id: "1",
              participant: {
                __typename: "User",
                id: "7",
                displayName: "Alice",
                username: "alice",
                profilePicture: null,
              },
              score: null,
            },
          },
          {
            node: {
              __typename: "IndividualParticipant",
              id: "2",
              participant: null,
              score: null,
            },
          },
        ],
      },
    });
    renderWithMessages(<GameCard game={game} />);
    expect(screen.getByText("Alice vs Former player")).toBeInTheDocument();
  });

  describe("who you follow", () => {
    const ann = {
      id: "7",
      username: "ann",
      displayName: "Ann",
      profilePicture: { __typename: "ImageResource" as const, thumbnailUrl: "/ann.png" },
    };

    it("is named on a list that shows it", () => {
      renderWithMessages(
        <GameCard game={basketballGameCard({ viewerFollowingUsers: { nodes: [ann] } })} showFollowing />,
      );
      expect(screen.getByText("Ann played")).toBeInTheDocument();
    });

    it("is left out of a list that does not show it", () => {
      renderWithMessages(
        <GameCard game={basketballGameCard({ viewerFollowingUsers: { nodes: [ann] } })} />,
      );
      expect(screen.queryByText(/played/)).not.toBeInTheDocument();
    });

    it("does not say you played when it names nobody", () => {
      renderWithMessages(<GameCard game={basketballGameCard()} showFollowing />);
      expect(screen.queryByText("You played")).not.toBeInTheDocument();
    });

    it("says you played when the list knows that you did", () => {
      renderWithMessages(<GameCard game={basketballGameCard()} showFollowing viewerPlayed />);
      expect(screen.getByText("You played")).toBeInTheDocument();
    });
  });
});

import { act, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";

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

import { GameCard } from "@/features/game/game-card";
import type { GameCardFragment } from "@/features/game/game-card.generated";
import {
  GameAnswer,
  GameKind,
  GameResultState,
  GameStatus,
  ParticipationType,
} from "@/graphql/enums.generated";
import { ServerNowProvider } from "@/hooks/use-now-by-minute";
import {
  belongsToSeason,
  MADE_UP_TOKEN,
  mockResult,
  mockSingles,
  mockTeam,
  mockUserRef,
  nameless,
  pointsScore,
} from "../../../tests/fixtures/mock-data/games";
import { invitedBy, viewer } from "../../helpers/answerable-game";
import { basketballGameCard } from "../../helpers/basketball-game-card";
import { renderWithMessages, WithMessages } from "../../helpers/render-with-messages";
import { teamSides } from "../../helpers/team-sides";
import { unknownScoreSides, unknownSport } from "../../helpers/unknown-sport";

describe("GameCard", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-03-12T19:00:00Z") });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  const ahead = { gameStatus: GameStatus.SCHEDULED, startDate: "2026-03-14T19:00:00Z" };

  it.each([
    ["was invited and has not answered", invitedBy("Ben"), 1],
    ["was invited by somebody who is not shown", invitedBy(null), 1],
    ["was invited and is in", invitedBy("Ben", GameAnswer.IN), 0],
    ["was invited and can't", invitedBy("Ben", GameAnswer.OUT), 0],
    ["has not answered and was invited by nobody", viewer(null), 0],
    ["has no place", null, 0],
  ])("marks as invited only somebody who still has to answer: who %s", (_who, viewerAthlete, marks) => {
    renderWithMessages(<GameCard game={basketballGameCard({ ...ahead, viewerAthlete })} />);
    expect(screen.queryAllByText("Invited")).toHaveLength(marks);
  });

  it.each([
    ["was played", { gameStatus: GameStatus.COMPLETE }],
    ["is cancelled", { ...ahead, gameStatus: GameStatus.CANCELLED }],
    ["should have started", { gameStatus: GameStatus.SCHEDULED }],
  ])("marks nobody as invited to a game that %s", (_what, game) => {
    renderWithMessages(
      <GameCard game={basketballGameCard({ ...game, viewerAthlete: invitedBy("Ben") })} />,
    );
    expect(screen.queryByText("Invited")).toBeNull();
  });

  it.each([
    {
      what: "whether the game is coming",
      game: { gameStatus: GameStatus.SCHEDULED, places: 10, startDate: "2026-03-12T19:02:00Z" },
      onServer: "0 of 10 in",
      inBrowser: null,
    },
    {
      what: "how long ago the game was",
      game: { startDate: "2026-03-12T18:50:00Z" },
      onServer: "10 minutes ago",
      inBrowser: "15 minutes ago",
    },
  ])(
    "is taken over as the server drew it by a browser five minutes ahead, which then says $what",
    async ({ game, onServer, inBrowser }) => {
      const page = (
        <WithMessages>
          <ServerNowProvider now={new Date()}>
            <GameCard game={basketballGameCard(game)} />
          </ServerNowProvider>
        </WithMessages>
      );
      const container = document.createElement("div");
      container.innerHTML = renderToString(page);
      document.body.append(container);
      expect(screen.getByText(onServer)).toBeInTheDocument();
      vi.setSystemTime(new Date("2026-03-12T19:05:00Z"));

      const onRecoverableError = vi.fn();
      const root = await act(async () => hydrateRoot(container, page, { onRecoverableError }));
      onTestFinished(() => {
        act(() => root.unmount());
        container.remove();
      });

      expect(onRecoverableError).not.toHaveBeenCalled();
      expect(screen.queryByText(onServer)).not.toBeInTheDocument();
      if (inBrowser) expect(screen.getByText(inBrowser)).toBeInTheDocument();
    },
  );

  it("renders a completed game with Final status and scores", () => {
    renderWithMessages(<GameCard game={basketballGameCard()} />);
    expect(screen.getByText("Final")).toBeInTheDocument();
    expect(screen.getByText("45")).toBeInTheDocument();
    expect(screen.getByText("38")).toBeInTheDocument();
    expect(screen.getByText("Team Alpha")).toBeInTheDocument();
    expect(screen.getByText("Team Beta")).toBeInTheDocument();
  });

  it("says Final once for a game that is over, and that it is the final score to a screen reader", () => {
    renderWithMessages(<GameCard game={basketballGameCard()} />);
    const status = screen.getByRole("img", { name: "Game finished, final score" });
    expect(status).toHaveTextContent(/^Final$/);
    expect(within(status).queryByRole("img")).not.toBeInTheDocument();
  });

  it.each([
    ["in no league", null, GameResultState.FINAL, "Final", ["Team Alpha"]],
    ["in a league and confirmed", GameKind.REGULAR, GameResultState.FINAL, "Final", ["Team Alpha"]],
    [
      "in a league and not confirmed",
      GameKind.REGULAR,
      GameResultState.NOT_CONFIRMED,
      "Not confirmed yet",
      [],
    ],
  ])("marks the winner of a game %s only when its score counts", (_what, kind, state, word, winners) => {
    renderWithMessages(
      <GameCard game={basketballGameCard({ kind, result: mockResult({ state }) })} />,
    );
    expect(screen.getByText(word).hasAttribute("role")).toBe(state === GameResultState.FINAL);
    expect(
      screen.queryAllByText("Winner").map((mark) => mark.closest("p")?.lastChild?.textContent),
    ).toEqual(winners);
  });

  it.each([
    [
      "one team forfeited",
      { result: mockResult({ state: GameResultState.FORFEIT, isStated: true }) },
      "Forfeit",
      "Team Beta win.",
    ],
    [
      "nobody counted",
      { result: mockResult({ isStated: true }) },
      "Final",
      "Team Beta won. Nobody counted.",
    ],
  ])("says who won when %s", (_what, game, word, sentence) => {
    const sides = teamSides(null, null);
    renderWithMessages(
      <GameCard game={basketballGameCard({ sides, winnerSide: { id: "11" }, ...game })} />,
    );
    expect(screen.getByText(word)).toBeInTheDocument();
    expect(screen.getByText(sentence)).toBeInTheDocument();
  });

  it.each([
    ["is ahead", "2026-03-14T19:00:00Z", 1],
    ["has passed", "2026-03-12T18:00:00Z", 0],
  ])("says that a planned game has not started only while its start %s", (_what, startDate, times) => {
    renderWithMessages(
      <GameCard game={basketballGameCard({ gameStatus: GameStatus.SCHEDULED, startDate })} />,
    );
    expect(screen.queryAllByText(/Game not yet started/)).toHaveLength(times);
  });

  it("shows no status text or label for a status it does not know", () => {
    renderWithMessages(
      <GameCard game={basketballGameCard({ gameStatus: "POSTPONED" as GameStatus })} />,
    );
    expect(screen.getByText("Team Alpha")).toBeInTheDocument();
    expect(screen.queryByText(/POSTPONED/)).not.toBeInTheDocument();
    expect(document.querySelector("[aria-label]")).toBeNull();
  });

  it("links to the league's season beside the link to the game, not inside it", () => {
    renderWithMessages(<GameCard game={basketballGameCard(belongsToSeason)} />);

    const [season, game] = screen.getAllByRole("link");
    expect(season).toHaveAttribute("href", "/league/7?season=71");
    expect(game).toHaveAttribute("href", "/game/1");
    expect(game).not.toContainElement(season);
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
              sides: unknownScoreSides,
            })}
          />,
        );
        expect(screen.getByText("Team Alpha vs Team Beta")).toBeInTheDocument();
        expect(screen.getByRole("link").parentElement).toHaveClass("bg-card");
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
        <GameCard game={basketballGameCard({ ...unknownSport, sides: [] })} />,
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
            basketballFormat: "NINE_ON_NINE" as never,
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
  });

  it("keeps the relative time for a recent timed game, inside a time element", () => {
    const { container } = renderWithMessages(<GameCard game={basketballGameCard()} />);
    expect(container.querySelector('time[datetime="2026-03-10T19:00:00Z"]')).toHaveTextContent(
      "2 days ago",
    );
  });

  it.each([
    ["planned for tomorrow", "2026-03-13T17:00:00Z"],
    ["planned a month ago", "2026-02-10T17:00:00Z"],
  ])("says how long ago a finished game was played that was %s", (_plan, startDate) => {
    const { container } = renderWithMessages(
      <GameCard game={basketballGameCard({ startDate, startedAt: "2026-03-12T17:00:00Z" })} />,
    );
    expect(screen.getByText("2 hours ago")).toBe(
      container.querySelector('time[datetime="2026-03-12T17:00:00Z"]'),
    );
  });

  it("shows when a live game started, not its plan", () => {
    renderWithMessages(
      <GameCard
        game={basketballGameCard({
          gameStatus: GameStatus.IN_PROGRESS,
          startDate: "2026-03-13T17:00:00Z",
          localStart: "2026-03-13T13:00",
          startedAt: "2026-03-12T17:00:00Z",
        })}
      />,
    );
    expect(screen.getByText(/^Mar 12, 2026, 1:00\sPM$/)).toBeInTheDocument();
  });

  it("shows the planned day of a game forfeited before it, not a time ahead", () => {
    renderWithMessages(
      <GameCard
        game={basketballGameCard({
          result: mockResult({ state: GameResultState.FORFEIT, isStated: true }),
          startDate: "2026-03-13T17:00:00Z",
          localStart: "2026-03-13T13:00",
        })}
      />,
    );
    expect(screen.getByText(/^Mar 13, 2026, 1:00\sPM$/)).toBeInTheDocument();
  });

  it("wraps an upcoming game's date in a time element", () => {
    const { container } = renderWithMessages(
      <GameCard game={basketballGameCard({ gameStatus: GameStatus.SCHEDULED })} />,
    );
    expect(container.querySelector('time[datetime="2026-03-10T19:00:00Z"]')).toHaveTextContent(
      /^Tue, Mar 10 · 3:00\sPM$/,
    );
  });

  it.each([
    ["one side has", pointsScore(45)],
    ["both sides have", null],
  ])("shows only the matchup of a complete game when %s no score", (_who, scoreA) => {
    const sides = teamSides(scoreA, null);
    renderWithMessages(<GameCard game={basketballGameCard({ sides })} />);
    expect(screen.getByText("Team Alpha vs Team Beta")).toBeInTheDocument();
    expect(screen.queryByText(/^(45|0|Winner|Tie|No score recorded)$/)).not.toBeInTheDocument();
  });

  it.each([
    [GameStatus.COMPLETE, 45, "Winner"],
    [GameStatus.COMPLETE, 38, "Tie"],
    [GameStatus.IN_PROGRESS, 45, undefined],
    [GameStatus.IN_PROGRESS, 38, undefined],
  ])("of a %s game with %i to 38 says %s", (gameStatus, pointsA, result) => {
    const sides = teamSides(pointsScore(pointsA), pointsScore(38));
    renderWithMessages(<GameCard game={basketballGameCard({ gameStatus, sides })} />);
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

  it("renders an upcoming game without a score block", () => {
    const upcoming = basketballGameCard({
      gameStatus: GameStatus.SCHEDULED,
      sides: teamSides(pointsScore(45), pointsScore(38)),
    });
    renderWithMessages(<GameCard game={upcoming} />);
    expect(screen.getByText("Team Alpha vs Team Beta")).toBeInTheDocument();
    expect(screen.queryByText("45")).not.toBeInTheDocument();
  });

  describe("without exactly two sides", () => {
    const [alpha, beta] = teamSides(pointsScore(45), null);
    const gamma = mockTeam({ id: "12", name: "Team Gamma", score: pointsScore(0) });

    it.each([
      ["one side of a planned game", GameStatus.SCHEDULED, [beta], ["Team Beta"]],
      [
        "three sides of a planned game without totals",
        GameStatus.SCHEDULED,
        [alpha, beta, gamma],
        ["Team Alpha", "Team Beta", "Team Gamma"],
      ],
      [
        "three sides of a finished game, each with the total it has",
        GameStatus.COMPLETE,
        [alpha, beta, gamma],
        ["Team Alpha45", "Team Beta", "Team Gamma0"],
      ],
    ])("lists %s", (_what, gameStatus, sides, listed) => {
      renderWithMessages(<GameCard game={basketballGameCard({ gameStatus, sides })} />);

      expect(screen.getAllByRole("listitem").map((side) => side.textContent)).toEqual(listed);
      expect(screen.queryByText(/ vs |Winner|Tie/)).not.toBeInTheDocument();
      expect(screen.getByText("Basketball · 5v5")).toBeInTheDocument();
    });
  });

  it("says that an upcoming game has not started, when it starts and the reader's own time", () => {
    vi.stubEnv("TZ", "America/Los_Angeles");
    vi.setSystemTime(new Date("2026-03-09T19:00:00Z"));
    renderWithMessages(
      <GameCard game={basketballGameCard({ gameStatus: GameStatus.SCHEDULED })} />,
    );
    expect(screen.getByRole("link").textContent).toMatch(
      /Game not yet started, Tue, Mar 10 · 3:00\sPM, 12:00\sPM your time/,
    );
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
          sides: [],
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

  it("links to a game for anyone with the link by that link", () => {
    renderWithMessages(
      <GameCard game={basketballGameCard({ visibility: "LINK", shareToken: MADE_UP_TOKEN })} />,
    );
    expect(screen.getByRole("link")).toHaveAttribute("href", `/game/1?token=${MADE_UP_TOKEN}`);
  });

  it.each<[string, GameCardFragment["place"], number | null, string | undefined]>([
    [
      "a name and a city",
      { name: "Riverside Park", address: { city: "Los Angeles", state: "CA" } },
      null,
      "Riverside Park · Los Angeles, CA",
    ],
    [
      "a name, a city and a distance",
      { name: "Riverside Park", address: { city: "Los Angeles", state: "CA" } },
      1609.344,
      "Riverside Park · Los Angeles, CA · 1.0 mi",
    ],
    [
      "no name",
      { name: null, address: { city: "Los Angeles", state: "CA" } },
      null,
      "Los Angeles, CA",
    ],
    ["only a city", { name: null, address: { city: "Berlin", state: null } }, null, "Berlin"],
    ["typed words", { name: "Mike's garage", address: null }, null, "Mike's garage"],
    ["no place", null, null, undefined],
  ])("says where a game with %s is played", (_what, place, distance, text) => {
    const { container } = renderWithMessages(
      <GameCard game={basketballGameCard({ place })} distance={distance} />,
    );
    const row = container.querySelector(".lucide-map-pin")?.parentElement;
    expect(row?.textContent?.replaceAll("\u00a0", " ")).toBe(text);
  });

  it("says on which court the game is played", () => {
    const place = { name: "Riverside Park", address: { city: "Los Angeles", state: "CA" } };
    renderWithMessages(<GameCard game={basketballGameCard({ place, court: "Court 3" })} />);
    expect(screen.getByRole("link").textContent?.replaceAll("\u00a0", " ")).toContain(
      "Riverside Park · Court 3 · Los Angeles, CA",
    );
  });

  it("leaves out where the game is played on a page that says it once for all", () => {
    const place = { name: "Riverside Park", address: { city: "Los Angeles", state: "CA" } };
    const { container } = renderWithMessages(
      <GameCard game={basketballGameCard({ place })} showPlace={false} />,
    );
    expect(screen.getByRole("link")).not.toHaveTextContent(/Riverside Park|Los Angeles/);
    expect(container.querySelector(".lucide-map-pin")).not.toBeInTheDocument();
  });

  it("applies the sport wash to the card", () => {
    renderWithMessages(<GameCard game={basketballGameCard()} />);
    const card = screen.getByRole("link").parentElement;
    expect(card?.className).toContain("from-sport-basketball");
  });

  it.each([
    ["nobody in it", null],
    ["somebody without a name", nameless],
  ])("names a singles side with %s Athlete", (_who, person) => {
    const game = basketballGameCard({
      gameStatus: GameStatus.SCHEDULED,
      participationType: ParticipationType.INDIVIDUAL,
      sides: [
        mockSingles(mockUserRef("7", "Alice"), { id: "1" }),
        mockSingles(person, { id: "2" }),
      ],
    });
    renderWithMessages(<GameCard game={game} />);
    expect(screen.getByText("Alice vs Athlete")).toBeInTheDocument();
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

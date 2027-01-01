import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/features/game-page/game-score-block", () => ({
  GameScoreBlock: ({ statusPill }: { statusPill: React.ReactNode }) => statusPill,
}));

import { GameDetailHero } from "@/features/game-page/game-detail-hero";
import { GameHeroContent } from "@/features/game-page/game-hero-content";
import { GameResultState, GameStatus } from "@/graphql/enums.generated";
import { mockResult, pointsScore } from "../../../tests/fixtures/mock-data/games";
import { hoursFromNow } from "../../helpers/answerable-game";
import { basketballGameDetail } from "../../helpers/basketball-game-detail";
import { renderWithMessages } from "../../helpers/render-with-messages";
import { teamSides } from "../../helpers/team-sides";

function renderStatus(gameStatus: GameStatus) {
  const { container } = renderWithMessages(
    <GameHeroContent game={basketballGameDetail({ gameStatus })} />,
  );
  return container.querySelector('[data-slot="badge"]');
}

describe("GameHeroContent status", () => {
  it("names a known status and describes it to a screen reader", () => {
    renderStatus(GameStatus.COMPLETE);

    expect(screen.getByLabelText("Game finished, final score")).toHaveTextContent("Final");
  });

  it.each([
    ["with a score", teamSides(pointsScore(45), pointsScore(38)), "Not confirmed yet"],
    ["without one", teamSides(null, null), "No score yet"],
  ])("never says Final for a league game %s that nobody confirmed", (_what, sides, word) => {
    renderWithMessages(
      <GameHeroContent
        game={basketballGameDetail({
          gameStatus: GameStatus.COMPLETE,
          result: mockResult({ state: GameResultState.NOT_CONFIRMED }),
          sides,
        })}
      />,
    );

    expect(screen.getByText(word)).toHaveAttribute("id", "game-status");
  });

  it.each([
    ["is ahead", 1, ["Upcoming"]],
    ["has passed", -1, []],
  ])("says Upcoming only while the start %s, and has a place for the focus", (_what, hours, words) => {
    renderWithMessages(
      <GameHeroContent
        game={basketballGameDetail({
          gameStatus: GameStatus.SCHEDULED,
          startDate: hoursFromNow(hours),
        })}
      />,
    );

    expect(screen.queryAllByText("Upcoming").map(({ textContent }) => textContent)).toEqual(words);
    expect(document.querySelectorAll("#game-status")).toHaveLength(1);
  });

  it("shows no status badge for a status it does not know", () => {
    expect(renderStatus("POSTPONED" as GameStatus)).toBeNull();
  });
});

describe("a cancelled game", () => {
  const cancelled = { gameStatus: GameStatus.CANCELLED, sides: [] };

  it("says so without teams too, with the note under it", () => {
    renderWithMessages(
      <GameDetailHero
        game={basketballGameDetail({ ...cancelled, cancelNote: "The field is under water" })}
      />,
    );

    const status = screen.getByLabelText("Game cancelled");
    expect(status).toHaveTextContent("Cancelled");
    expect(status.nextElementSibling).toHaveTextContent("The field is under water");
    expect(document.querySelectorAll("time")).toHaveLength(1);
  });

  it("shows nothing under the status without a note", () => {
    renderWithMessages(<GameHeroContent game={basketballGameDetail(cancelled)} />);

    expect(screen.getByLabelText("Game cancelled").nextElementSibling).toBeNull();
  });
});

it.each([
  GameStatus.SCHEDULED,
  GameStatus.IN_PROGRESS,
  GameStatus.COMPLETE,
  GameStatus.CANCELLED,
])(
  "the page says who can see a game right under its date: %s",
  (gameStatus) => {
    renderWithMessages(<GameDetailHero game={basketballGameDetail({ gameStatus })} />);

    const audience = screen.getByText("Who can see this: Everyone");
    expect(audience.previousElementSibling).toContainElement(document.querySelector("time"));
  },
);

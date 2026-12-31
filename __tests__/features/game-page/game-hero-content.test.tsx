import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/features/game-page/game-score-block", () => ({
  GameScoreBlock: ({ statusPill }: { statusPill: React.ReactNode }) => statusPill,
}));

import { GameDetailHero } from "@/features/game-page/game-detail-hero";
import { GameHeroContent } from "@/features/game-page/game-hero-content";
import { GameStatus } from "@/graphql/enums.generated";
import { basketballGameDetail } from "../../helpers/basketball-game-detail";
import { renderWithMessages } from "../../helpers/render-with-messages";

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

  it("shows no status badge for a status it does not know", () => {
    expect(renderStatus("POSTPONED" as GameStatus)).toBeNull();
  });
});

it.each([GameStatus.SCHEDULED, GameStatus.IN_PROGRESS, GameStatus.COMPLETE])(
  "the page says who can see a game right under its date: %s",
  (gameStatus) => {
    renderWithMessages(<GameDetailHero game={basketballGameDetail({ gameStatus })} />);

    const audience = screen.getByText("Who can see this: Everyone");
    expect(audience.previousElementSibling).toContainElement(document.querySelector("time"));
  },
);

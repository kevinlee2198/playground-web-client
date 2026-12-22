import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/components/game/live/game-detail-client", () => ({
  useGameLiveContext: () => null,
}));
vi.mock("@/components/game/game-score-block", () => ({
  GameScoreBlock: ({ statusPill }: { statusPill: React.ReactNode }) => statusPill,
}));

import { GameHeroContent } from "@/components/game/live/game-hero-content";
import { GameStatus } from "@/graphql/enums.generated";
import { basketballGameDetail } from "../../../helpers/basketball-game-detail";
import { renderWithMessages } from "../../../helpers/render-with-messages";

function renderStatus(gameStatus: GameStatus) {
  const { container } = renderWithMessages(
    <GameHeroContent game={basketballGameDetail({ gameStatus })} formattedDate="Mar 10" />,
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

import { screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";

vi.mock("@/app/[locale]/game/participant-actions", () => ({
  updateParticipantScores: vi.fn(),
}));

import { GameScoreBlock } from "@/components/game/game-score-block";
import { GameStatus } from "@/graphql/enums.generated";
import { basketballGameDetail } from "../../helpers/basketball-game-detail";
import { renderWithMessages } from "../../helpers/render-with-messages";

it.each([
  [GameStatus.COMPLETE, 0],
  [GameStatus.FINALIZED, 1],
])("marks a %s game as confirmed %i times", (gameStatus, marks) => {
  renderWithMessages(
    <GameScoreBlock game={basketballGameDetail({ gameStatus })} statusPill={null} />,
  );

  expect(screen.queryAllByText("Confirmed")).toHaveLength(marks);
});

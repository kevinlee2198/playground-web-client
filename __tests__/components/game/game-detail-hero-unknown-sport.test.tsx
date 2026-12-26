import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";


vi.mock("@/i18n/navigation", () => ({ Link: "a" }));
vi.mock("@/components/game/live/game-detail-client", () => ({
  useGameLiveContext: () => null,
}));
vi.mock("@/app/[locale]/game/score-actions", () => ({ saveGameScore: vi.fn() }));

import { GameDetailHero } from "@/components/game/game-detail-hero";
import { GameStatus } from "@/graphql/enums.generated";
import type { GameDetailFragment } from "@/components/game/live/game-detail-client.generated";
import { basketballGameDetail } from "../../helpers/basketball-game-detail";
import { renderWithMessages } from "../../helpers/render-with-messages";
import { unknownScoreSides, unknownSport } from "../../helpers/unknown-sport";

function renderHero(overrides: Partial<GameDetailFragment>) {
  return renderWithMessages(
    <GameDetailHero
      game={basketballGameDetail({
        ...unknownSport,
        participants: unknownScoreSides,
        ...overrides,
      })}
    />,
  );
}

describe("GameDetailHero with a sport it does not know", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it.each([
    [GameStatus.SCHEDULED, "Upcoming"],
    [GameStatus.IN_PROGRESS, "Live"],
    [GameStatus.COMPLETE, "Final"],
  ])("shows a %s game's matchup and status on the neutral surface", async (gameStatus, status) => {
    const { container } = await renderHero({ gameStatus });

    expect(screen.getByText("Team Alpha vs Team Beta")).toBeInTheDocument();
    expect(screen.getByText(status)).toBeInTheDocument();
    expect(container.querySelector("section")).toHaveClass("bg-card");
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(container.innerHTML).not.toMatch(/CRICKET|sports\.|undefined|-sport-/);
  });
});

import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next-intl/server", async () => {
  const { createFormatter, createTranslator } = await import("next-intl");
  const { getMessageFallback } = await import("@/i18n/message-fallback");
  const { default: messages } = await import("../../../messages/en.json");
  return {
    getTranslations: () =>
      Promise.resolve(createTranslator({ locale: "en", messages, getMessageFallback })),
    getFormatter: () =>
      Promise.resolve(createFormatter({ locale: "en", timeZone: "UTC" })),
  };
});

vi.mock("@/i18n/navigation", () => ({ Link: "a" }));
vi.mock("@/components/game/live/game-detail-client", () => ({
  useGameLiveContext: () => null,
}));
vi.mock("@/app/[locale]/game/participant-actions", () => ({
  updateParticipantScores: vi.fn(),
}));

import { GameDetailHero } from "@/components/game/game-detail-hero";
import { GameStatus } from "@/graphql/enums.generated";
import type { GameDetailFragment } from "@/components/game/live/game-detail-client.generated";
import { basketballGameDetail } from "../../helpers/basketball-game-detail";
import { gameViewerCan } from "../../helpers/game-viewer-can";
import { renderWithMessages } from "../../helpers/render-with-messages";
import { unknownSport } from "../../helpers/unknown-sport";

async function renderHero(overrides: Partial<GameDetailFragment>) {
  return renderWithMessages(
    await GameDetailHero({
      game: basketballGameDetail({
        ...unknownSport,
        viewerCan: gameViewerCan({ update: true }),
        ...overrides,
      }),
      locationText: null,
    }),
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

  it("does not claim that a recorded score is missing, nor offers to edit it", async () => {
    await renderHero({ gameStatus: GameStatus.COMPLETE, scoreRecorded: true });

    expect(screen.queryByText("No score recorded")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit Score" })).not.toBeInTheDocument();
  });
});

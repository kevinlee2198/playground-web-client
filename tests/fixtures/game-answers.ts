import type { NextFixture } from "next/experimental/testmode/playwright";
import {
  GamePageDocument,
  GamePageViewerDocument,
} from "@/app/[locale]/game/[id]/game-page.generated";
import {
  GameBasketballStatsDocument,
  GameTennisStatsDocument,
} from "@/app/[locale]/game/[id]/game-stats.generated";
import type { GameStatsRows } from "@/components/game/game-stats";
import { answer } from "./graphql-mock";
import { mockGame, type MockGame } from "./mock-data/games";
import { TEST_BACKEND_USER_ID } from "./test-ids";

const FAILED_READ = { data: null };

function answerGame(next: NextFixture, game: MockGame | null) {
  next.onFetch(answer(GamePageDocument, () => ({ data: { game } })));
}

export function answerVisitedGamePage(next: NextFixture, overrides?: Partial<MockGame>) {
  answerGame(next, mockGame(overrides));
}

function answerViewer(next: NextFixture) {
  next.onFetch(
    answer(GamePageViewerDocument, () => ({ data: { me: { id: TEST_BACKEND_USER_ID } } })),
  );
}

export function answerMissingGamePage(next: NextFixture) {
  answerGame(next, null);
  answerViewer(next);
}

export function answerGamePage(
  next: NextFixture,
  overrides?: Partial<MockGame>,
  {
    basketballStats = [],
    tennisStats = [],
  }: Pick<GameStatsRows, "basketballStats" | "tennisStats"> = {},
) {
  const game = mockGame(overrides);
  answerGame(next, game);
  answerViewer(next);
  if (game.gameStatus === "SCHEDULED") return;
  if (game.sportType === "BASKETBALL") {
    next.onFetch(
      answer(GameBasketballStatsDocument, () =>
        basketballStats ? { data: { basketballStats: { edges: basketballStats } } } : FAILED_READ,
      ),
    );
  }
  if (game.sportType === "TENNIS") {
    next.onFetch(
      answer(GameTennisStatsDocument, () =>
        tennisStats ? { data: { tennisStats: { edges: tennisStats } } } : FAILED_READ,
      ),
    );
  }
}

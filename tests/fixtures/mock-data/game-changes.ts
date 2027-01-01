import type { GameChangeFragment } from "@/features/game-page/reads/game-changes.generated";

export type MockChange = GameChangeFragment;

export function mockChange(overrides: Partial<MockChange> = {}): MockChange {
  return {
    id: "change-1",
    action: "RESULT_SENT",
    by: { name: "Ann" },
    changedAt: "2026-12-29T19:05:00Z",
    winnerSide: null,
    scoreBefore: null,
    scoreAfter: [21, 18],
    note: null,
    ...overrides,
  };
}

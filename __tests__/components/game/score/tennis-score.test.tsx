import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));

import { TennisScore } from "@/components/game/score/tennis-score";
import type { GameParticipant, TennisSetScore } from "@/lib/types/game";

function makeParticipant(id: string, name: string, setsWon: number, sets: TennisSetScore[]): GameParticipant {
  return {
    __typename: "TeamInstance",
    id,
    name,
    roster: [],
    guests: [],
    metadata: { __typename: "TennisParticipantMetadata", setsWon, sets },
  };
}

describe("TennisScore", () => {
  it("shows each set's games, with the loser's tiebreak points after a 7-6 set", () => {
    const a = makeParticipant("1", "Team A", 1, [
      { gamesWon: 7, tiebreakPoints: null },
      { gamesWon: 6, tiebreakPoints: 4 },
      { gamesWon: 6, tiebreakPoints: null },
      { gamesWon: 2, tiebreakPoints: null },
    ]);
    const b = makeParticipant("2", "Team B", 1, [
      { gamesWon: 6, tiebreakPoints: 5 },
      { gamesWon: 7, tiebreakPoints: null },
      { gamesWon: 3, tiebreakPoints: null },
    ]);

    const { container } = render(<TennisScore participantA={a} participantB={b} />);

    const pills = Array.from(container.querySelectorAll(".rounded-full"), (pill) => pill.textContent);
    expect(pills).toEqual(["7-6(5)", "6(4)-7", "6-3", "2-0"]);
  });
});

import { describe, expect, it } from "vitest";
import { sidesScore } from "@/components/game/score/side-scores";
import { pointsScore, setsScore, tennisScore } from "../../../../tests/fixtures/mock-data/games";
import { unknownScore } from "../../../helpers/unknown-sport";

const noTiebreak = { tiebreakA: null, tiebreakB: null };

describe("sidesScore", () => {
  it("has the points of both sides and no sets", () => {
    expect(sidesScore(pointsScore(45), pointsScore(38))).toEqual({
      totalA: 45,
      totalB: 38,
      sets: [],
    });
  });

  it("has the sets won as the server counts them, and each set", () => {
    expect(sidesScore(setsScore(4, [25, 20, 9]), setsScore(3, [20, 25, 7]))).toEqual({
      totalA: 4,
      totalB: 3,
      sets: [
        { a: 25, b: 20, ...noTiebreak },
        { a: 20, b: 25, ...noTiebreak },
        { a: 9, b: 7, ...noTiebreak },
      ],
    });
  });

  it("has the tennis sets won as the server counts them, and a tiebreak only for the loser of a 7–6 set", () => {
    const a = tennisScore(4, [[7, 7], [6, 4], [6, 2]]);
    const b = tennisScore(3, [[6, 5], [7, 7], [3, 1]]);

    expect(sidesScore(a, b)).toEqual({
      totalA: 4,
      totalB: 3,
      sets: [
        { a: 7, b: 6, tiebreakA: null, tiebreakB: 5 },
        { a: 6, b: 7, tiebreakA: 4, tiebreakB: null },
        { a: 6, b: 3, ...noTiebreak },
      ],
    });
  });

  it.each([
    ["points", pointsScore(0)],
    ["sets", setsScore(0, [])],
    ["tennis", tennisScore(0, [])],
  ])("takes 0–0 in %s for a score", (_kind, score) => {
    expect(sidesScore(score, score)).toEqual({ totalA: 0, totalB: 0, sets: [] });
  });

  it.each([
    ["neither side has one", null, null],
    ["only the first side has one", pointsScore(3), null],
    ["only the second side has one", null, pointsScore(3)],
    ["the sides have two kinds", setsScore(1, []), tennisScore(1, [])],
    ["the kind is unknown", unknownScore, unknownScore],
  ])("is null when %s", (_case, a, b) => {
    expect(sidesScore(a, b)).toBeNull();
  });
});

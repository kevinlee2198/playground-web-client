import type { SideScoreFragment } from "@/graphql/game.generated";
import type { SideTotalFragment } from "./side-total.generated";

export interface SidesScore {
  totalA: number;
  totalB: number;
  sets: { a: number; b: number; tiebreakA: number | null; tiebreakB: number | null }[];
}

export function totalOf(score: SideTotalFragment | null): number | null {
  switch (score?.__typename) {
    case "PointsScore":
      return score.points;
    case "SetsScore":
    case "TennisScore":
      return score.setsWon;
    default:
      return null;
  }
}

export function lostInTiebreak(games: number | null, otherGames: number | null): boolean {
  return games === 6 && otherGames === 7;
}

export function sidesScore(
  a: SideScoreFragment | null,
  b: SideScoreFragment | null,
): SidesScore | null {
  if (a?.__typename === "PointsScore" && b?.__typename === "PointsScore") {
    return { totalA: a.points, totalB: b.points, sets: [] };
  }
  if (a?.__typename === "SetsScore" && b?.__typename === "SetsScore") {
    return {
      totalA: a.setsWon,
      totalB: b.setsWon,
      sets: a.sets.map(({ points }, index) => ({
        a: points,
        b: b.sets[index].points,
        tiebreakA: null,
        tiebreakB: null,
      })),
    };
  }
  if (a?.__typename === "TennisScore" && b?.__typename === "TennisScore") {
    return {
      totalA: a.setsWon,
      totalB: b.setsWon,
      sets: a.sets.map((setA, index) => {
        const setB = b.sets[index];
        return {
          a: setA.games,
          b: setB.games,
          tiebreakA: lostInTiebreak(setA.games, setB.games) ? setA.tiebreakPoints : null,
          tiebreakB: lostInTiebreak(setB.games, setA.games) ? setB.tiebreakPoints : null,
        };
      }),
    };
  }
  return null;
}

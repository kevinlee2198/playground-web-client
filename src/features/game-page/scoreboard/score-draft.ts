import { lostInTiebreak, totalOf } from "@/features/game/score/side-scores";
import type { SideScoreFragment } from "@/graphql/game.generated";
import type { SideScoreInput } from "@/graphql/inputs.generated";
import type { Translator } from "@/i18n/translator";
import type { SportScoreSettings } from "@/lib/constants";
import { z } from "zod";

export const MAX_SETS = 25;
const MAX_POINTS = 999;
const MAX_GAMES = 99;
const MAX_TIEBREAK_POINTS = 99;

export type ScoreDraft<Entry = number | null> =
  | { kind: "points"; a: Entry; b: Entry }
  | { kind: "sets"; sets: { a: Entry; b: Entry }[] }
  | {
      kind: "tennis";
      sets: { a: Entry; b: Entry; tiebreakA: number | null; tiebreakB: number | null }[];
    };

export type DraftOf<Kind extends ScoreDraft["kind"]> = Extract<ScoreDraft, { kind: Kind }>;

export function draftOf(
  { kind }: SportScoreSettings,
  scoreA: SideScoreFragment | null,
  scoreB: SideScoreFragment | null,
  start: number | null,
): ScoreDraft {
  const first = scoreA || scoreB ? null : start;
  switch (kind) {
    case "points":
      return {
        kind,
        a: scoreA?.__typename === "PointsScore" ? scoreA.points : start,
        b: scoreB?.__typename === "PointsScore" ? scoreB.points : start,
      };
    case "sets": {
      const setsA = scoreA?.__typename === "SetsScore" ? scoreA.sets : [];
      const setsB = scoreB?.__typename === "SetsScore" ? scoreB.sets : [];
      const count = Math.max(setsA.length, setsB.length);
      const missing = count === 0 ? first : start;
      return {
        kind,
        sets: Array.from({ length: count || 1 }, (_, index) => ({
          a: setsA.at(index)?.points ?? missing,
          b: setsB.at(index)?.points ?? missing,
        })),
      };
    }
    case "tennis": {
      const setsA = scoreA?.__typename === "TennisScore" ? scoreA.sets : [];
      const setsB = scoreB?.__typename === "TennisScore" ? scoreB.sets : [];
      const count = Math.max(setsA.length, setsB.length);
      const missing = count === 0 ? first : start;
      return {
        kind,
        sets: Array.from({ length: count || 1 }, (_, index) => ({
          a: setsA.at(index)?.games ?? missing,
          b: setsB.at(index)?.games ?? missing,
          tiebreakA: setsA.at(index)?.tiebreakPoints ?? null,
          tiebreakB: setsB.at(index)?.tiebreakPoints ?? null,
        })),
      };
    }
  }
}

export function totalsDraftOf(
  scoreA: SideScoreFragment | null,
  scoreB: SideScoreFragment | null,
): DraftOf<"points"> {
  return { kind: "points", a: totalOf(scoreA), b: totalOf(scoreB) };
}

export function isEntered(draft: ScoreDraft): boolean {
  const parts = draft.kind === "points" ? [draft] : draft.sets;
  return parts.some(({ a, b }) => a !== null || b !== null);
}

export function draftSchema(
  { kind }: SportScoreSettings,
  t: Translator,
  maxPoints = MAX_POINTS,
): z.ZodType<ScoreDraft<number>, ScoreDraft> {
  function numberUpTo(max: number) {
    const error = t("common.errors.numberRange", { min: 0, max });
    return z.int(error).min(0, error).max(max, error);
  }

  const points = numberUpTo(maxPoints);

  switch (kind) {
    case "points":
      return z.object({ kind: z.literal(kind), a: points, b: points });
    case "sets":
      return z.object({ kind: z.literal(kind), sets: z.array(z.object({ a: points, b: points })) });
    case "tennis": {
      const games = numberUpTo(MAX_GAMES);
      const tiebreak = numberUpTo(MAX_TIEBREAK_POINTS).nullable();
      const typed = z.number().or(z.nan()).nullable();
      const error = t("common.errors.numberRange", { min: 0, max: MAX_TIEBREAK_POINTS });
      const set = z
        .object({ a: games, b: games, tiebreakA: typed, tiebreakB: typed })
        .refine(
          ({ a, b, tiebreakA }) =>
            !lostInTiebreak(a, b) || tiebreak.safeParse(tiebreakA).success,
          { error, path: ["tiebreakA"] },
        )
        .refine(
          ({ a, b, tiebreakB }) =>
            !lostInTiebreak(b, a) || tiebreak.safeParse(tiebreakB).success,
          { error, path: ["tiebreakB"] },
        );
      return z.object({ kind: z.literal(kind), sets: z.array(set) });
    }
  }
}

export function toSideScores(draft: ScoreDraft<number>): [SideScoreInput, SideScoreInput] {
  switch (draft.kind) {
    case "points":
      return [{ points: draft.a }, { points: draft.b }];
    case "sets":
      return [
        { sets: draft.sets.map(({ a }) => ({ points: a })) },
        { sets: draft.sets.map(({ b }) => ({ points: b })) },
      ];
    case "tennis":
      return [
        {
          tennisSets: draft.sets.map(({ a, b, tiebreakA }) => ({
            games: a,
            tiebreakPoints: lostInTiebreak(a, b) ? tiebreakA : null,
          })),
        },
        {
          tennisSets: draft.sets.map(({ a, b, tiebreakB }) => ({
            games: b,
            tiebreakPoints: lostInTiebreak(b, a) ? tiebreakB : null,
          })),
        },
      ];
  }
}

import { lostInTiebreak } from "@/components/game/score/side-scores";
import type { SideScoreFragment } from "@/graphql/game.generated";
import type { SideScoreInput } from "@/graphql/inputs.generated";
import type { Translator } from "@/i18n/translator";
import type { SportScoreSettings } from "@/lib/constants";
import { z } from "zod";

const MAX_SETS = 25;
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
      return {
        kind,
        sets: Array.from({ length: Math.max(setsA.length, setsB.length) }, (_, index) => ({
          a: setsA.at(index)?.points ?? start,
          b: setsB.at(index)?.points ?? start,
        })),
      };
    }
    case "tennis": {
      const setsA = scoreA?.__typename === "TennisScore" ? scoreA.sets : [];
      const setsB = scoreB?.__typename === "TennisScore" ? scoreB.sets : [];
      return {
        kind,
        sets: Array.from({ length: Math.max(setsA.length, setsB.length) }, (_, index) => ({
          a: setsA.at(index)?.games ?? start,
          b: setsB.at(index)?.games ?? start,
          tiebreakA: setsA.at(index)?.tiebreakPoints ?? null,
          tiebreakB: setsB.at(index)?.tiebreakPoints ?? null,
        })),
      };
    }
  }
}

export function withNewSet(draft: ScoreDraft, start: number | null): ScoreDraft {
  switch (draft.kind) {
    case "points":
      return draft;
    case "sets":
      return { ...draft, sets: [...draft.sets, { a: start, b: start }] };
    case "tennis":
      return {
        ...draft,
        sets: [...draft.sets, { a: start, b: start, tiebreakA: null, tiebreakB: null }],
      };
  }
}

export function draftSchema(
  settings: SportScoreSettings,
  bestOf: number,
  t: Translator,
): z.ZodType<ScoreDraft<number>, ScoreDraft> {
  function numberUpTo(max: number) {
    const error = t("common.errors.numberRange", { max });
    return z.int(error).min(0, error).max(max, error);
  }

  if (settings.kind === "points") {
    const points = numberUpTo(MAX_POINTS);
    return z.object({ kind: z.literal("points"), a: points, b: points });
  }

  const { unit } = settings;
  const max = Math.min(bestOf, MAX_SETS);
  const noSets = t("game.scoreboard.noSets", { unit });
  const tooManySets = t("game.scoreboard.tooManySets", { unit, max });

  if (settings.kind === "sets") {
    const points = numberUpTo(MAX_POINTS);
    return z.object({
      kind: z.literal("sets"),
      sets: z.array(z.object({ a: points, b: points })).min(1, noSets).max(max, tooManySets),
    });
  }

  const games = numberUpTo(MAX_GAMES);
  const tiebreak = numberUpTo(MAX_TIEBREAK_POINTS).nullable();
  const set = z
    .object({ a: games, b: games, tiebreakA: tiebreak, tiebreakB: tiebreak })
    .refine(
      ({ a, b, tiebreakA, tiebreakB }) =>
        (tiebreakA !== null) === lostInTiebreak(a, b) &&
        (tiebreakB !== null) === lostInTiebreak(b, a),
      t("game.scoreboard.tiebreakRule"),
    );
  return z.object({
    kind: z.literal("tennis"),
    sets: z.array(set).min(1, noSets).max(max, tooManySets),
  });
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
        { tennisSets: draft.sets.map((set) => ({ games: set.a, tiebreakPoints: set.tiebreakA })) },
        { tennisSets: draft.sets.map((set) => ({ games: set.b, tiebreakPoints: set.tiebreakB })) },
      ];
  }
}

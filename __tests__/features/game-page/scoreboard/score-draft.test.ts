import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import {
  draftOf,
  draftSchema,
  type ScoreDraft,
  toSideScores,
} from "@/features/game-page/scoreboard/score-draft";
import type { SideScoreFragment } from "@/graphql/game.generated";
import type { SideScoreInput } from "@/graphql/inputs.generated";
import type { SportScoreSettings } from "@/lib/constants";
import messages from "../../../../messages/en.json";
import { pointsScore, setsScore, tennisScore } from "../../../../tests/fixtures/mock-data/games";

const t = createTranslator({ locale: "en", messages });

const points: SportScoreSettings = { kind: "points" };
const sets: SportScoreSettings = { kind: "sets", unit: "set" };
const tennis: SportScoreSettings = { kind: "tennis", unit: "set" };

type Side = number | null;
type TennisSet = [a: Side, b: Side, tiebreakA?: Side, tiebreakB?: Side];

function pointsDraft(a: Side, b: Side): ScoreDraft {
  return { kind: "points", a, b };
}

function setsDraft(...played: [a: Side, b: Side][]): ScoreDraft {
  return { kind: "sets", sets: played.map(([a, b]) => ({ a, b })) };
}

function tennisDraft(...played: TennisSet[]): ScoreDraft {
  return {
    kind: "tennis",
    sets: played.map(([a, b, tiebreakA = null, tiebreakB = null]) => ({
      a,
      b,
      tiebreakA,
      tiebreakB,
    })),
  };
}

function problems(settings: SportScoreSettings, draft: ScoreDraft): [string, string][] {
  const { error } = draftSchema(settings, t).safeParse(draft);
  return (error?.issues ?? []).map(({ path, message }) => [path.join("."), message]);
}

describe("a saved score", () => {
  it.each<
    [string, SportScoreSettings, [SideScoreFragment, SideScoreFragment], ScoreDraft, SideScoreInput[]]
  >([
    [
      "points",
      points,
      [pointsScore(45), pointsScore(0)],
      pointsDraft(45, 0),
      [{ points: 45 }, { points: 0 }],
    ],
    [
      "sets",
      sets,
      [setsScore(1, [25, 0]), setsScore(1, [0, 25])],
      setsDraft([25, 0], [0, 25]),
      [{ sets: [{ points: 25 }, { points: 0 }] }, { sets: [{ points: 0 }, { points: 25 }] }],
    ],
    [
      "tennis",
      tennis,
      [tennisScore(2, [7, 6]), tennisScore(0, [[6, 4], 3])],
      tennisDraft([7, 6, null, 4], [6, 3]),
      [
        {
          tennisSets: [
            { games: 7, tiebreakPoints: null },
            { games: 6, tiebreakPoints: null },
          ],
        },
        {
          tennisSets: [
            { games: 6, tiebreakPoints: 4 },
            { games: 3, tiebreakPoints: null },
          ],
        },
      ],
    ],
  ])("in %s opens as its draft, and is sent as it was", (_kind, settings, [a, b], draft, sent) => {
    expect(draftOf(settings, a, b, null)).toEqual(draft);
    expect(toSideScores(draftSchema(settings, t).parse(draft))).toEqual(sent);
  });
});

describe.each([0, null])("with the starting value %s", (start) => {
  it.each<
    [string, SportScoreSettings, SideScoreFragment | null, SideScoreFragment | null, ScoreDraft]
  >([
    ["points", points, null, null, pointsDraft(start, start)],
    ["sets", sets, null, null, setsDraft([start, start])],
    ["tennis", tennis, null, null, tennisDraft([start, start])],
    ["totals without sets", sets, setsScore(2, []), setsScore(1, []), setsDraft([null, null])],
    ["tennis totals without sets", tennis, tennisScore(2, []), tennisScore(1, []), tennisDraft([null, null])],
    ["points of side B", points, null, pointsScore(38), pointsDraft(start, 38)],
    ["sets of side A", sets, setsScore(1, [25, 0]), null, setsDraft([25, start], [0, start])],
    [
      "tennis of side B",
      tennis,
      null,
      tennisScore(1, [[6, 4], 3]),
      tennisDraft([start, 6, null, 4], [start, 3]),
    ],
  ])("opens %s", (_saved, settings, a, b, draft) => {
    expect(draftOf(settings, a, b, start)).toEqual(draft);
  });
});

describe("the rules", () => {
  const upTo999 = "Enter a whole number from 0 to 999.";
  const upTo99 = "Enter a whole number from 0 to 99.";

  it.each<[string, SportScoreSettings, ScoreDraft]>([
    ["the lowest and the highest points", points, pointsDraft(0, 999)],
    ["the lowest and the highest points in a set", sets, setsDraft([0, 999])],
    ["the highest games", tennis, tennisDraft([99, 97])],
    ["the highest tiebreak points", tennis, tennisDraft([7, 6, null, 99], [6, 7, 0])],
    ["a set without a winner", tennis, tennisDraft([3, 3])],
    ["a 7–6 set without its tiebreak", tennis, tennisDraft([7, 6], [6, 7])],
    [
      "tiebreak points that no longer belong to the set",
      tennis,
      tennisDraft([7, 5, null, 100], [7, 5, null, NaN]),
    ],
  ])("take %s", (_case, settings, draft) => {
    expect(problems(settings, draft)).toEqual([]);
  });

  it.each<[string, SportScoreSettings, ScoreDraft, [path: string, message: string][]]>([
    ["an empty number", points, pointsDraft(null, 3), [["a", upTo999]]],
    ["part of a point", points, pointsDraft(1.5, 3), [["a", upTo999]]],
    ["less than no points", points, pointsDraft(3, -1), [["b", upTo999]]],
    ["too many points", points, pointsDraft(3, 1000), [["b", upTo999]]],
    ["too many points in a set", sets, setsDraft([9, 3], [1000, 3]), [["sets.1.a", upTo999]]],
    [
      "too many games",
      tennis,
      tennisDraft([100, 98], [6, null]),
      [["sets.0.a", upTo99], ["sets.1.b", upTo99]],
    ],
    [
      "too many tiebreak points",
      tennis,
      tennisDraft([7, 6, null, 100], [6, 7, 100]),
      [["sets.0.tiebreakB", upTo99], ["sets.1.tiebreakA", upTo99]],
    ],
  ])("refuse %s, and say where", (_case, settings, draft, found) => {
    expect(problems(settings, draft)).toEqual(found);
  });
});

it("sends tiebreak points only for the side that lost 7–6", () => {
  const draft: ScoreDraft<number> = {
    kind: "tennis",
    sets: [
      { a: 7, b: 6, tiebreakA: 7, tiebreakB: 4 },
      { a: 7, b: 5, tiebreakA: null, tiebreakB: 4 },
    ],
  };

  expect(toSideScores(draft)).toEqual([
    {
      tennisSets: [
        { games: 7, tiebreakPoints: null },
        { games: 7, tiebreakPoints: null },
      ],
    },
    {
      tennisSets: [
        { games: 6, tiebreakPoints: 4 },
        { games: 5, tiebreakPoints: null },
      ],
    },
  ]);
});

import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import {
  draftOf,
  draftSchema,
  type ScoreDraft,
  toSideScores,
  withNewSet,
} from "@/components/game/scoreboard/score-draft";
import type { SideScoreFragment } from "@/graphql/game.generated";
import type { SideScoreInput } from "@/graphql/inputs.generated";
import type { SportScoreSettings } from "@/lib/constants";
import messages from "../../../../messages/en.json";
import { pointsScore, setsScore, tennisScore } from "../../../../tests/fixtures/mock-data/games";

const t = createTranslator({ locale: "en", messages });

const points: SportScoreSettings = { kind: "points" };
const sets: SportScoreSettings = { kind: "sets", unit: "set", bestOf: 5 };
const games: SportScoreSettings = { kind: "sets", unit: "game", bestOf: 3 };
const tennis: SportScoreSettings = { kind: "tennis", unit: "set", bestOf: 3 };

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

function problems(settings: SportScoreSettings, draft: ScoreDraft, bestOf = 5): string[] {
  const { error } = draftSchema(settings, bestOf, t).safeParse(draft);
  return [...new Set(error?.issues.map(({ message }) => message))];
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
      [setsScore(1, [25, 9]), setsScore(1, [20, 25])],
      setsDraft([25, 20], [9, 25]),
      [{ sets: [{ points: 25 }, { points: 9 }] }, { sets: [{ points: 20 }, { points: 25 }] }],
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
    expect(toSideScores(draftSchema(settings, 5, t).parse(draft))).toEqual(sent);
  });
});

it.each<[string, SportScoreSettings, ScoreDraft]>([
  ["points", points, pointsDraft(0, 0)],
  ["sets", sets, setsDraft()],
  ["tennis", tennis, tennisDraft()],
])("a missing score in %s opens with the starting value", (_kind, settings, draft) => {
  expect(draftOf(settings, null, null, 0)).toEqual(draft);
});

it.each<[string, ScoreDraft, ScoreDraft]>([
  ["sets", setsDraft([25, 20]), setsDraft([25, 20], [0, 0])],
  ["tennis", tennisDraft([6, 3]), tennisDraft([6, 3], [0, 0])],
])("a set added in %s has the starting value on both sides", (_kind, draft, longer) => {
  expect(withNewSet(draft, 0)).toEqual(longer);
});

describe("the rules", () => {
  const upTo999 = "Enter a whole number from 0 to 999.";
  const upTo99 = "Enter a whole number from 0 to 99.";
  const tiebreakRule =
    "Enter tiebreak points for the side that lost a 7–6 set, and for no other side.";

  it.each<[string, SportScoreSettings, ScoreDraft]>([
    ["the lowest and the highest points", points, pointsDraft(0, 999)],
    ["the lowest and the highest points in a set", sets, setsDraft([0, 999])],
    ["the highest games", tennis, tennisDraft([99, 97])],
    ["the highest tiebreak points", tennis, tennisDraft([7, 6, null, 99], [6, 7, 0])],
    ["a set without a winner", tennis, tennisDraft([3, 3])],
    ["as many sets as best of", sets, setsDraft([1, 0], [1, 0], [1, 0], [1, 0], [1, 0])],
  ])("take %s", (_case, settings, draft) => {
    expect(problems(settings, draft)).toEqual([]);
  });

  it.each<[string, SportScoreSettings, ScoreDraft, string]>([
    ["an empty number", points, pointsDraft(null, 3), upTo999],
    ["part of a point", points, pointsDraft(1.5, 3), upTo999],
    ["less than no points", points, pointsDraft(3, -1), upTo999],
    ["too many points", points, pointsDraft(3, 1000), upTo999],
    ["too many points in a set", sets, setsDraft([1000, 3]), upTo999],
    ["too many games", tennis, tennisDraft([100, 98]), upTo99],
    ["too many tiebreak points", tennis, tennisDraft([7, 6, null, 100]), upTo99],
    ["a 7–6 set without its tiebreak", tennis, tennisDraft([7, 6]), tiebreakRule],
    ["tiebreak points of the winner", tennis, tennisDraft([6, 7, 4, 7]), tiebreakRule],
    ["tiebreak points on another set", tennis, tennisDraft([6, 4, null, 3]), tiebreakRule],
    ["no set", sets, setsDraft(), "Add at least one set."],
    ["no game", games, setsDraft(), "Add at least one game."],
    ["no tennis set", tennis, tennisDraft(), "Add at least one set."],
  ])("refuse %s", (_case, settings, draft, message) => {
    expect(problems(settings, draft)).toEqual([message]);
  });

  it.each<[SportScoreSettings, ScoreDraft, number, string]>([
    [sets, setsDraft([1, 0], [1, 0]), 1, "Enter at most 1 set."],
    [games, setsDraft([1, 0], [1, 0], [1, 0], [1, 0]), 3, "Enter at most 3 games."],
    [tennis, tennisDraft([6, 0], [6, 0], [6, 0], [6, 0]), 3, "Enter at most 3 sets."],
    [sets, setsDraft(...Array.from({ length: 26 }, (): [Side, Side] => [1, 0])), 99, "Enter at most 25 sets."],
  ])("refuse more than best of, %#", (settings, draft, bestOf, message) => {
    expect(problems(settings, draft, bestOf)).toEqual([message]);
  });
});

import { SportType } from "@/graphql/enums.generated";
import { columnLabel } from "@/lib/stats/definition";
import { SPORT_CATEGORIES, STAT_CATEGORIES, type StatCategoryKey } from "@/lib/stats/categories";
import { describe, expect, it } from "vitest";
import messages from "../../../messages/en.json";
import { CATEGORY_KEYS, columnFieldsOf, statFieldsOf } from "../../helpers/stat-fields";

type MessageTree = { [key: string]: string | MessageTree };

function message(path: string): string | MessageTree | undefined {
  return path
    .split(".")
    .reduce<string | MessageTree | undefined>(
      (tree, key) => (typeof tree === "object" ? tree[key] : undefined),
      messages,
    );
}

const SERVER_COMPUTED: Partial<Record<StatCategoryKey, string[]>> = {
  BASKETBALL: [
    "points",
    "totalRebounds",
    "fieldGoalsMade",
    "fieldGoalsAttempted",
    "fieldGoalPercentage",
    "twoPointerPercentage",
    "threePointerPercentage",
    "freeThrowPercentage",
  ],
  VOLLEYBALL: ["points"],
  BASEBALL_BATTING: ["battingAverage"],
  BASEBALL_PITCHING: ["era"],
  BASEBALL_FIELDING: ["fieldingPercentage"],
};

const SIGNED_YARDS = [
  "passingYards",
  "rushingYards",
  "receivingYards",
  "interceptionReturnYards",
  "fumbleReturnYards",
  "puntReturnYards",
  "kickReturnYards",
];

const FLAGS = ["win", "loss", "creditedSave"];

function inputKind(field: string): string {
  if (SIGNED_YARDS.includes(field)) return "signedYards";
  if (FLAGS.includes(field)) return "flag";
  return field === "inningsPitched" ? "innings" : "count";
}

describe.each(CATEGORY_KEYS)("the %s definition", (category) => {
  const { definition } = STAT_CATEGORIES[category];
  const computed = new Set(SERVER_COMPUTED[category]);
  const enterable = statFieldsOf(category).filter((field) => !computed.has(field));

  it("is registered under its own category", () => {
    expect(definition.category).toBe(category);
  });

  it("gives every field a person can enter its kind of input, and no computed field one", () => {
    expect(definition.inputs).toEqual(
      Object.fromEntries(enterable.map((field) => [field, inputKind(field)])),
    );
  });

  it("shows every field of its rows in a column that holds the field itself", () => {
    const shown = definition.columns.flatMap((column, index): string[] =>
      column.kind === "computed" ? [] : columnFieldsOf(category)[index],
    );

    expect(shown.toSorted()).toEqual(statFieldsOf(category).toSorted());
  });

  it("has a short label and a full name for every column, and a name for each half of a pair", () => {
    const { namespace, columns } = definition;
    for (const column of columns) {
      const label = columnLabel(column);
      const halves = column.kind === "madeAttempted" ? [column.made, column.attempted] : [];

      expect(message(`game.stats.${namespace}.${label}`)).toEqual(expect.any(String));
      for (const key of [label, ...halves]) {
        expect(message(`game.stats.names.${namespace}.${key}`), key).toMatch(/^[A-Z][a-z]+/);
      }
    }
  });

  it("limits only fields a person can enter", () => {
    const ruled = definition.rules.flatMap((rule): string[] =>
      rule.kind === "notMore" ? [...rule.parts, rule.limit] : [...rule.flags],
    );

    expect(enterable).toEqual(expect.arrayContaining(ruled));
  });

  it("refuses more made than attempted in every pair a person can enter", () => {
    const pairs = definition.columns.flatMap((column) =>
      column.kind === "madeAttempted" && enterable.includes(column.made)
        ? [[column.made, column.attempted]]
        : [],
    );

    expect(
      definition.rules.flatMap((rule) =>
        rule.code === "MADE_EXCEEDS_ATTEMPTED" ? [[...rule.parts, rule.limit]] : [],
      ),
    ).toEqual(pairs);
  });

  it("sorts by default only by a sortable column, or not at all", () => {
    const sortable = definition.columns.flatMap((column) =>
      column.kind === "field" && column.highlight ? [column.key] : [],
    );

    expect([null, ...sortable]).toContain(definition.defaultSort);
  });
});

it("has the rules between stats that are not made/attempted pairs", () => {
  const rules = CATEGORY_KEYS.flatMap((category) =>
    STAT_CATEGORIES[category].definition.rules
      .filter((rule) => rule.code !== "MADE_EXCEEDS_ATTEMPTED")
      .map((rule) =>
        rule.kind === "notMore"
          ? `${rule.code}: ${rule.parts.join(" + ")} <= ${rule.limit}`
          : `${rule.code}: ${rule.flags.join(", ")}`,
      ),
  );

  expect(rules.toSorted()).toEqual([
    "ATTACKS_EXCEED_ATTEMPTS: kills + attackErrors <= attackAttempts",
    "EARNED_RUNS_EXCEED_RUNS: earnedRuns <= runsAllowed",
    "EXTRA_BASE_HITS_EXCEED_HITS: doubles + triples + homeRuns <= hits",
    "FUMBLES_LOST_EXCEED_FUMBLES: fumblesLost <= fumbles",
    "HITS_EXCEED_AT_BATS: hits <= atBats",
    "MORE_THAN_ONE_DECISION: win, loss, creditedSave",
    "RECEPTIONS_EXCEED_TARGETS: receptions <= targets",
  ]);
});

it("keeps tennis break points won on return apart from those saved on serve", () => {
  const { columns } = STAT_CATEGORIES.TENNIS.definition;
  const pairs = columns.flatMap((column) =>
    column.kind === "madeAttempted" && column.made.startsWith("breakPoints")
      ? [[column.made, column.attempted]]
      : [],
  );

  expect(pairs).toEqual([
    ["breakPointsConverted", "breakPointOpportunities"],
    ["breakPointsSaved", "breakPointsFaced"],
  ]);
});

it("uses each category in exactly one sport", () => {
  expect(Object.keys(SPORT_CATEGORIES).toSorted()).toEqual(Object.keys(SportType).toSorted());
  expect(Object.values(SPORT_CATEGORIES).flat().toSorted()).toEqual(CATEGORY_KEYS.toSorted());
});

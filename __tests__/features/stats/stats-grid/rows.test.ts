import {
  canEditRow,
  columnMaxima,
  gridRows,
  orderRows,
  type StatsViewer,
} from "@/features/stats/stats-grid/rows";
import { baseballPitchingStatsDefinition } from "@/features/stats/baseball";
import type { BaseballPitchingStatsRowFragment } from "@/features/stats/baseball.generated";
import { STAT_CATEGORIES } from "@/features/stats/categories";
import type { StatSort } from "@/features/stats/sort";
import { describe, expect, it } from "vitest";
import { mockBaseballPitchingStatsRow } from "../../../../tests/fixtures/mock-data/game-stats";
import { gridPlayer } from "../../../helpers/sortable-stats-grid";

type Pitching = BaseballPitchingStatsRowFragment;

function pitching(id: string, values: Partial<Pitching> = {}): Pitching {
  return { ...mockBaseballPitchingStatsRow(values), id: `row-${id}`, athlete: { id } };
}

const ROSTER = ["ann", "ben", "cat", "dan", "eve"].map((id) => gridPlayer(id, id));
const STATS = [
  pitching("gone", { strikeouts: 99 }),
  pitching("eve", { strikeouts: 7 }),
  pitching("dan"),
  pitching("cat", { strikeouts: 3 }),
  pitching("ben", { walks: 2 }),
];

const STAFF: StatsViewer = { athleteId: "dan", enterStats: true, enterOwnStats: true };
const SELF_REPORTER: StatsViewer = { athleteId: "ann", enterStats: false, enterOwnStats: true };
const WATCHER: StatsViewer = { athleteId: "ann", enterStats: false, enterOwnStats: false };
const VISITOR: StatsViewer = { athleteId: null, enterStats: false, enterOwnStats: false };

const BY_STRIKEOUTS: StatSort<Pitching> = { key: "strikeouts", direction: "descending" };

function rowsFor(viewer: StatsViewer, stats = STATS) {
  return gridRows({
    definition: baseballPitchingStatsDefinition,
    players: ROSTER,
    stats,
    viewer,
  });
}

function shown(viewer: StatsViewer, sort: StatSort<Pitching> | null = BY_STRIKEOUTS) {
  return orderRows(rowsFor(viewer), sort).map(({ player, isYou }) =>
    isYou ? `${player.id} (you)` : player.id,
  );
}

describe("who has a row", () => {
  it("is every player for someone who may enter for anyone, those without values last", () => {
    expect(shown(STAFF)).toEqual(["eve", "cat", "ben", "ann", "dan"]);
  });

  it("keeps players without values last whatever the sort", () => {
    expect(shown(STAFF, { key: "strikeouts", direction: "ascending" })).toEqual([
      "cat",
      "eve",
      "ben",
      "ann",
      "dan",
    ]);
    expect(shown(STAFF, null)).toEqual(["ben", "cat", "eve", "ann", "dan"]);
  });

  it("starts with their own row for someone who enters only their own, then players with a value", () => {
    expect(shown(SELF_REPORTER)).toEqual(["ann (you)", "eve", "cat", "ben"]);
    expect(shown({ ...SELF_REPORTER, athleteId: "cat" })).toEqual(["cat (you)", "eve", "ben"]);
  });

  it.each([
    ["someone watching", WATCHER],
    ["someone signed out", VISITOR],
  ])("is only players with a recorded value for %s", (_who, viewer) => {
    expect(shown(viewer)).toEqual(["eve", "cat", "ben"]);
  });

  it("gives a player whose values were all cleared an empty row or none", () => {
    expect(rowsFor(STAFF).find((row) => row.player.id === "dan")).toMatchObject({
      hasValues: false,
      stats: { id: "row-dan" },
    });
    expect(rowsFor(STAFF).find((row) => row.player.id === "ann")?.stats).toBeNull();
  });

  it.each(["BASEBALL_BATTING", "BASEBALL_PITCHING", "BASEBALL_FIELDING"] as const)(
    "is every player in %s when nothing was recorded there",
    (category) => {
      const { definition } = STAT_CATEGORIES[category];
      const players = gridRows<never>({
        definition: definition as never,
        players: ROSTER,
        stats: [],
        viewer: STAFF,
      }).map((row) => row.player.id);

      expect(players).toEqual(["ann", "ben", "cat", "dan", "eve"]);
    },
  );
});

it("leaves rows with the same number in the order of the players", () => {
  const same = ["eve", "cat", "ann", "ben"].map((id) => pitching(id, { strikeouts: 5 }));
  const rows = orderRows(rowsFor(WATCHER, same), BY_STRIKEOUTS);

  expect(rows.map(({ player }) => player.id)).toEqual(["ann", "ben", "cat", "eve"]);
});

describe("canEditRow", () => {
  it("is every row, one's own row or none", () => {
    expect([STAFF, SELF_REPORTER, WATCHER, VISITOR].map((v) => canEditRow(v, "ann"))).toEqual([
      true,
      true,
      false,
      false,
    ]);
    expect(canEditRow(SELF_REPORTER, "ben")).toBe(false);
  });
});

describe("columnMaxima", () => {
  it("finds the best recorded value of each stat", () => {
    expect([...columnMaxima(rowsFor(STAFF), ["strikeouts", "inningsPitched"])]).toEqual([
      ["strikeouts", 7],
    ]);
  });

  it("has none for a stat with one recorded value, or with the same value for everyone", () => {
    const rows = rowsFor(STAFF, [
      pitching("ann", { strikeouts: 4, walks: 0, pitchCount: 9 }),
      pitching("ben", { walks: 0, pitchCount: 9 }),
      pitching("cat", { walks: 0, pitchCount: 7 }),
    ]);
    expect([...columnMaxima(rows, ["strikeouts", "walks", "pitchCount"])]).toEqual([
      ["pitchCount", 9],
    ]);
  });
});

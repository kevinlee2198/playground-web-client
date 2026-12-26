import { NOTHING_ENTERED } from "@/components/game/stats-grid/entering";
import {
  enteredRow,
  gridLayout,
  gridMatrix,
  type GridTarget,
  isEditableTarget,
  showsSlash,
  targetText,
} from "@/components/game/stats-grid/grid-layout";
import {
  columnLabel,
  type NumberFormatter,
  type StatsDefinition,
} from "@/lib/stats/definition";
import { STAT_CATEGORIES } from "@/lib/stats/categories";
import { describe, expect, it } from "vitest";
import { mockBasketballStatsRow } from "../../../../tests/fixtures/mock-data/game-stats";
import { CATEGORY_KEYS } from "../../../helpers/stat-fields";

const formatter: NumberFormatter = {
  number: (value, options) => new Intl.NumberFormat("en", options).format(value),
};

interface Row {
  made: number | null;
  attempted: number | null;
  value: number | null;
  win: boolean | null;
}

const row: Row = { made: null, attempted: null, value: null, win: null };
const base = { id: "points", columnId: "points", input: null } as const;
const made: GridTarget<Row> = { ...base, kind: "made", key: "made", otherKey: "attempted" };
const attempted: GridTarget<Row> = {
  ...base,
  kind: "attempted",
  key: "attempted",
  otherKey: "made",
};
const win: GridTarget<Row> = { ...base, kind: "flag", key: "win" };

function basketball() {
  return gridLayout(STAT_CATEGORIES.BASKETBALL.definition);
}

describe("gridLayout", () => {
  it("gives a column one target and a made/attempted pair two", () => {
    const { columns, targets } = basketball();

    expect(columns.find(({ id }) => id === "points")).toMatchObject({ span: 1, sortKey: "points" });
    expect(columns.find(({ id }) => id === "freeThrows")).toMatchObject({ span: 2, sortKey: null });
    expect(
      targets.filter(({ columnId }) => columnId === "freeThrows").map(({ id }) => id),
    ).toEqual(["freeThrowsMade", "freeThrowsAttempted"]);
  });

  it("knows the input of each target, and none for worked-out stats", () => {
    const inputs = Object.fromEntries(basketball().targets.map(({ id, input }) => [id, input]));

    expect(inputs).toMatchObject({
      assists: "count",
      freeThrowsMade: "count",
      points: null,
      fieldGoalsMade: null,
      fieldGoalsAttempted: null,
      freeThrowPercentage: null,
    });
  });

  it("puts the player first in the header and in every row", () => {
    const layout = basketball();
    const matrix = gridMatrix(layout, ["1", "2"], new Set(["2"]));

    expect(matrix.rowKeys).toEqual(["1", "2"]);
    expect(matrix.header.slice(0, 2)).toEqual([
      { id: "player", sortable: false },
      { id: "points", sortable: true },
    ]);
    expect(matrix.body[0]).toEqual({ id: "player", columnId: "player", input: null });
    expect(matrix.body).toContainEqual({ id: "assists", columnId: "assists", input: "count" });
    expect(matrix.editableRows).toEqual(new Set(["2"]));
    expect(matrix.header).toHaveLength(layout.columns.length + 1);
    expect(matrix.body).toHaveLength(layout.targets.length + 1);
  });

  it.each(CATEGORY_KEYS)("tells every target and column of %s apart", (category) => {
    const { columns } = STAT_CATEGORIES[category].definition;
    const { targets } = gridLayout<never>(
      STAT_CATEGORIES[category].definition as StatsDefinition<never>,
    );

    expect(new Set(columns.map(columnLabel)).size).toBe(columns.length);
    expect(new Set(targets.map(({ id }) => id)).size).toBe(targets.length);
  });
});

describe("isEditableTarget", () => {
  it.each([
    [true, true, "count"],
    [false, true, null],
    [false, false, "count"],
  ] as const)("is %s when the row's right is %s and the input is %s", (editable, canEdit, input) => {
    expect(isEditableTarget({ canEdit }, { input })).toBe(editable);
  });
});

describe("enteredRow", () => {
  const { definition } = STAT_CATEGORIES.BASKETBALL;
  const typed = (value: number | null) => ({ shown: value, send: { set: value } });

  it("has the newest number a person entered, and the server's where nothing was entered", () => {
    const server = mockBasketballStatsRow({ assists: 1, steals: 1, blocks: 1, points: 9 });

    expect(
      enteredRow(definition, server, {
        unsaved: { ann: { assists: typed(3) } },
        request: {
          id: "request",
          entries: { ann: { assists: typed(2), steals: typed(null) } },
          state: "sending",
        },
      }),
    ).toMatchObject({ assists: 3, steals: null, blocks: 1, points: 9 });
  });

  it("is empty for a player without a row", () => {
    const row = enteredRow(definition, null, NOTHING_ENTERED);

    expect(row).toEqual(
      Object.fromEntries(Object.keys(definition.inputs).map((field) => [field, null])),
    );
  });
});

describe("targetText", () => {
  it("is empty for a player without stats and for a missing value", () => {
    for (const target of [made, attempted, win]) {
      expect(targetText(target, null, formatter, false)).toBe("");
      expect(targetText(target, row, formatter, false)).toBe("");
    }
  });

  it("shows a missing half of a pair as zero once the other half has a value", () => {
    expect(targetText(made, { ...row, attempted: 5 }, formatter, false)).toBe("0");
    expect(targetText(attempted, { ...row, made: 3 }, formatter, false)).toBe("0");
  });

  it("shows an empty half of a pair as empty in a row that can be edited", () => {
    expect(targetText(made, { ...row, attempted: 5 }, formatter, true)).toBe("");
    expect(targetText(attempted, { ...row, made: 3 }, formatter, true)).toBe("");
    expect(targetText(attempted, { ...row, attempted: 5 }, formatter, true)).toBe("5");
  });

  it("shows a tick for yes and nothing for no", () => {
    expect(targetText(win, { ...row, win: true }, formatter, false)).toBe("✓");
    expect(targetText(win, { ...row, win: false }, formatter, false)).toBe("");
  });

  it.each([
    [undefined, 1234, "1234"],
    [undefined, -5, "\u22125"],
    [{ style: "percent" }, 0.4567, "45.7%"],
    [{ style: "decimal", digits: 3 }, 0.25, "0.250"],
    [{ style: "decimal", digits: 3 }, -0.125, "\u22120.125"],
  ] as const)("formats with %o", (format, value, text) => {
    const target: GridTarget<Row> = { ...base, kind: "number", valueOf: (r) => r.value, format };
    expect(targetText(target, { ...row, value }, formatter, false)).toBe(text);
  });
});

describe("showsSlash", () => {
  it("follows the made half once either half has a value", () => {
    expect(showsSlash(made, { ...row, attempted: 5 })).toBe(true);
    expect(showsSlash(made, { ...row, made: 0 })).toBe(true);
    expect(showsSlash(made, row)).toBe(false);
    expect(showsSlash(made, null)).toBe(false);
    expect(showsSlash(attempted, { ...row, made: 3, attempted: 5 })).toBe(false);
  });
});

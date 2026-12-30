import {
  applied,
  type CellProblem,
  type CellValue,
  cellState,
  type Entering,
  type Entries,
  type Entry,
  nextRequest,
  NOTHING_ENTERED,
  onlyOf,
  problemsOf,
  type RowEntries,
  type SaveRequest,
  shownOf,
  type StatValues,
  tapped,
  unsent,
  withEntry,
} from "@/features/stats/stats-grid/entering";
import {
  baseballBattingStatsDefinition as batting,
  baseballPitchingStatsDefinition as pitching,
} from "@/features/stats/baseball";
import type { InputKind } from "@/features/stats/definition";
import { describe, expect, it } from "vitest";

const [HITS_IN_AT_BATS, EXTRA_BASE_HITS_IN_HITS] = batting.rules;

function typed(value: CellValue): Entry {
  return { shown: value, send: { set: value } };
}

function counted(shown: number, add: number): Entry {
  return { shown, send: { add } };
}

function tapsOn(start: CellValue, ...taps: (1 | -1)[]): Entries {
  return taps.reduce<Entries>((entries, by) => {
    const shown = entries.ann?.hits?.shown ?? start;
    return withEntry(entries, "ann", "hits", tapped(shown, by, "count")!);
  }, {});
}

function request(state: SaveRequest["state"], entries: Entries): SaveRequest {
  return { id: "first", entries, state };
}

describe("the entries of one cell", () => {
  it("adds up the taps of one cell", () => {
    expect(tapsOn(4, 1, 1, -1)).toEqual({ ann: { hits: counted(5, 1) } });
    expect(tapsOn(4, 1, -1)).toEqual({});
  });

  it("keeps the other cells when the taps of one cancel out", () => {
    const others = { ann: { walks: typed(1) }, ben: { hits: typed(2) } };
    const entered = withEntry(others, "ann", "hits", counted(5, 1));

    expect(withEntry(entered, "ann", "hits", counted(4, -1))).toEqual(others);
  });

  it("a tap on a typed number stays a typed number", () => {
    const entries = withEntry({}, "ann", "hits", typed(7));

    expect(withEntry(entries, "ann", "hits", tapped(7, 1, "count")!)).toEqual({
      ann: { hits: typed(8) },
    });
  });

  it("a typed number replaces the taps before it", () => {
    expect(withEntry(tapsOn(4, 1, 1), "ann", "hits", typed(3))).toEqual({
      ann: { hits: typed(3) },
    });
  });
});

describe("a tap", () => {
  it.each<[InputKind, CellValue]>([
    ["count", 0],
    ["count", null],
    ["innings", 0],
    ["innings", null],
    ["signedYards", -99],
  ])("does nothing below the lowest number: %s at %j", (kind, shown) => {
    expect(tapped(shown, -1, kind)).toBeNull();
  });

  it("takes yards from -99 to 999", () => {
    expect(tapped(null, -1, "signedYards")).toEqual(counted(-1, -1));
    expect(tapped(-98, -1, "signedYards")).toEqual(counted(-99, -1));
    expect(tapped(998, 1, "signedYards")).toEqual(counted(999, 1));
  });

  it.each<InputKind>(["count", "signedYards", "innings"])(
    "does nothing above the highest number: %s",
    (kind) => {
      expect(tapped(999, 1, kind)).toBeNull();
    },
  );

  it("does nothing on a flag", () => {
    expect(tapped(true, 1, "flag")).toBeNull();
  });

  it.each([
    [6.2, 1, 7],
    [7, -1, 6.2],
    [6.1, 1, 6.2],
    [0.1, -1, 0],
  ] as const)("counts innings in outs: %d and %d is %d", (shown, by, next) => {
    expect(tapped(shown, by, "innings")).toEqual(counted(next, by));
  });
});

describe("entries on top of a row", () => {
  const row = { hits: 2, inningsPitched: 6.2, walks: 1 };
  const entries = { hits: typed(null), inningsPitched: counted(5, 2), strikeouts: counted(9, 1) };

  it("adds an amount to the row's own number", () => {
    expect(applied(row, entries, { ...batting.inputs, ...pitching.inputs })).toEqual({
      hits: null,
      inningsPitched: 7.1,
      strikeouts: 1,
      walks: 1,
    });
  });

  it("shows the numbers as they were entered", () => {
    expect(shownOf(entries)).toEqual({ hits: null, inningsPitched: 5, strikeouts: 9 });
  });
});

describe("the problems of a row", () => {
  it("holds back what breaks a rule only once another entry is held back", () => {
    const entries = { hits: typed(4), doubles: typed(2), walks: typed(1) };

    expect(problemsOf(batting, { atBats: 3, hits: 1 }, entries)).toEqual({
      hits: HITS_IN_AT_BATS,
      doubles: EXTRA_BASE_HITS_IN_HITS,
    });
  });

  it("allows as many as the limit", () => {
    expect(problemsOf(batting, { atBats: 3 }, { hits: typed(3) })).toEqual({});
  });

  it("allows one decision", () => {
    const [, oneDecision] = pitching.rules;

    expect(problemsOf(pitching, { win: false }, { loss: typed(true) })).toEqual({});
    expect(problemsOf(pitching, { win: true }, { loss: typed(true) })).toEqual({
      loss: oneDecision,
    });
  });

  it("checks an amount against the server's number, not the shown one", () => {
    const entries = { walks: counted(999, 1) };

    expect(problemsOf(batting, { walks: 998 }, entries)).toEqual({});
    expect(problemsOf(batting, { walks: 999 }, entries)).toEqual({ walks: "range" });
  });

  it("says the range when an out is taken from a number that is 0 by now", () => {
    const entries = { inningsPitched: counted(0, -1) };

    expect(problemsOf(pitching, { inningsPitched: 0 }, entries)).toEqual({
      inningsPitched: "range",
    });
  });

  it.each<[string, StatValues | null, RowEntries]>([
    ["the player has no row", null, { hits: typed(4) }],
    ["the row has none", { atBats: null }, { hits: typed(4) }],
    ["it is being cleared", { atBats: 3 }, { hits: typed(4), atBats: typed(null) }],
  ])("lets a rule rest while its limit is empty: %s", (_when, row, entries) => {
    expect(problemsOf(batting, row, entries)).toEqual({});
  });

  it.each<[number, CellProblem | null]>([
    [6.3, "innings"],
    [6.25, "innings"],
    [1000, "range"],
    [999.1, "range"],
    [999, null],
    [6.1, null],
    [6.2, null],
  ])("refuses 6.3 and 6.25 innings, and 1000: %d", (value, problem) => {
    expect(problemsOf(pitching, null, { inningsPitched: typed(value) })).toEqual(
      problem ? { inningsPitched: problem } : {},
    );
  });
});

describe("the next request", () => {
  const rows: Readonly<Record<string, StatValues>> = { ann: { atBats: 3 }, ben: { atBats: 4 } };
  const problemsIn = (athleteId: string, entries: RowEntries) =>
    problemsOf(batting, rows[athleteId], entries);

  it("holds back both sides of a broken rule and lets the others go", () => {
    const entering: Entering = {
      unsaved: {
        ann: { atBats: typed(2), hits: typed(3), walks: typed(1) },
        ben: { hits: typed(4) },
      },
      request: null,
    };

    expect(problemsIn("ann", entering.unsaved.ann)).toEqual({
      atBats: HITS_IN_AT_BATS,
      hits: HITS_IN_AT_BATS,
    });
    expect(nextRequest(entering, "first", problemsIn)).toEqual({
      unsaved: { ann: { atBats: typed(2), hits: typed(3) } },
      request: request("sending", { ann: { walks: typed(1) }, ben: { hits: typed(4) } }),
    });
  });

  it("is none while nothing can go", () => {
    const entering: Entering = { unsaved: { ann: { hits: typed(4) } }, request: null };

    expect(nextRequest(entering, "first", problemsIn)).toBe(entering);
    expect(nextRequest(NOTHING_ENTERED, "first", problemsIn)).toBe(NOTHING_ENTERED);
  });

  it("puts the entries of a refused request under the newer ones", () => {
    const refused = request("refused", {
      ann: { hits: counted(3, 1), walks: typed(2), runs: counted(1, 1) },
      ben: { hits: typed(1) },
    });

    expect(
      unsent({
        unsaved: { ann: { hits: counted(4, 1), walks: typed(5) }, cat: { hits: typed(6) } },
        request: refused,
      }),
    ).toEqual({
      unsaved: {
        ann: { hits: counted(4, 2), walks: typed(5), runs: counted(1, 1) },
        ben: { hits: typed(1) },
        cat: { hits: typed(6) },
      },
      request: null,
    });
  });
});

it("keeps only the entries of the players who are left", () => {
  const entries = { ann: { hits: typed(1) }, ben: { hits: typed(2) } };

  expect(onlyOf(entries, new Set(["ben", "cat"]))).toEqual({ ben: { hits: typed(2) } });
});

describe("the state of a cell", () => {
  const here = { ann: { hits: typed(1) } };
  const elsewhere = { ben: { hits: typed(1) } };

  it.each<[string, Entering, CellProblem | undefined, string]>([
    ["no entry", NOTHING_ENTERED, undefined, "saved"],
    ["an entry in another row only", { unsaved: elsewhere, request: null }, undefined, "saved"],
    ["unsaved alone", { unsaved: here, request: null }, undefined, "saving"],
    ["with a problem", { unsaved: here, request: null }, "range", "notSaved"],
    [
      "behind a request that is out",
      { unsaved: here, request: request("sending", elsewhere) },
      undefined,
      "saving",
    ],
    [
      "behind one without an answer",
      { unsaved: here, request: request("noAnswer", elsewhere) },
      undefined,
      "notSaved",
    ],
    [
      "with a problem, over a request that is out",
      { unsaved: here, request: request("sending", here) },
      "range",
      "notSaved",
    ],
    [
      "in a request that is out",
      { unsaved: {}, request: request("sending", here) },
      undefined,
      "saving",
    ],
    [
      "in one without an answer",
      { unsaved: {}, request: request("noAnswer", here) },
      undefined,
      "notSaved",
    ],
    [
      "in a refused one",
      { unsaved: {}, request: request("refused", here) },
      undefined,
      "notSaved",
    ],
  ])("says saving, not saved, saved: %s", (_where, entering, problem, state) => {
    expect(cellState(entering, "ann", "hits", problem)).toBe(state);
  });
});

import type { GridMatrix } from "@/components/game/stats-grid/grid-layout";
import {
  cellAt,
  type GridKey,
  type KeyContext,
  positionOf,
  resolveKey,
} from "@/components/game/stats-grid/grid-navigation";
import { describe, expect, it } from "vitest";

const matrix: GridMatrix = {
  rowKeys: ["r1", "r2", "r3", "r4", "r5", "r6"],
  header: [
    { id: "player", sortable: false },
    { id: "points", sortable: true },
    { id: "shots", sortable: false },
    { id: "fouls", sortable: false },
  ],
  body: [
    { id: "player", columnId: "player", input: null },
    { id: "points", columnId: "points", input: null },
    { id: "made", columnId: "shots", input: "count" },
    { id: "attempted", columnId: "shots", input: "count" },
    { id: "fouls", columnId: "fouls", input: "count" },
  ],
  editableRows: new Set(),
};

const entry: GridMatrix = {
  rowKeys: ["r1", "r2", "r3", "r4"],
  header: ["player", "points", "shots", "yards", "innings", "win"].map((id) => ({
    id,
    sortable: id === "points",
  })),
  body: [
    { id: "player", columnId: "player", input: null },
    { id: "points", columnId: "points", input: null },
    { id: "made", columnId: "shots", input: "count" },
    { id: "attempted", columnId: "shots", input: "count" },
    { id: "yards", columnId: "yards", input: "signedYards" },
    { id: "innings", columnId: "innings", input: "innings" },
    { id: "win", columnId: "win", input: "flag" },
  ],
  editableRows: new Set(["r1", "r2", "r4"]),
};

const ownRowOnly: GridMatrix = { ...entry, editableRows: new Set(["r2"]) };

interface PressOptions extends Partial<GridKey>, Partial<KeyContext> {
  on?: GridMatrix;
}

function press(key: string, from: string, options: PressOptions = {}): string {
  const {
    on = matrix,
    visibleRows = 3,
    isTyping = false,
    isTabReleased = false,
    isTouch = false,
    ...modifiers
  } = options;
  const [rowKey, targetId] = from.split(" ");
  const intent = resolveKey(
    { key, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, ...modifiers },
    { rowKey, targetId },
    on,
    { visibleRows, isTyping, isTabReleased, isTouch },
  );
  switch (intent.kind) {
    case "move":
      return `${intent.to.rowKey} ${intent.to.targetId}`;
    case "sort":
      return `sort ${intent.columnId}`;
    case "edit":
      return `edit ${intent.to.rowKey} ${intent.to.targetId} ${intent.text}`;
    case "typeOver":
      return `type over ${intent.to.rowKey} ${intent.to.targetId}`;
    case "set":
      return `set ${intent.value}`;
    case "tap":
      return `tap ${intent.by}`;
    default:
      return intent.kind;
  }
}

describe("resolveKey", () => {
  it.each([
    ["ArrowRight", "r1 player", "r1 points"],
    ["ArrowRight", "r1 points", "r1 made"],
    ["ArrowRight", "r1 made", "r1 attempted"],
    ["ArrowRight", "r1 attempted", "r1 fouls"],
    ["ArrowLeft", "r1 fouls", "r1 attempted"],
    ["ArrowLeft", "r1 attempted", "r1 made"],
    ["ArrowLeft", "r1 points", "r1 player"],
    ["ArrowRight", "header points", "header shots"],
    ["ArrowDown", "r1 attempted", "r2 attempted"],
    ["ArrowUp", "r2 attempted", "r1 attempted"],
  ])("%s moves by one target from %s to %s", (key, from, to) => {
    expect(press(key, from)).toBe(to);
  });

  it.each([
    ["ArrowLeft", "r1 player"],
    ["ArrowRight", "r1 fouls"],
    ["ArrowRight", "header fouls"],
    ["ArrowUp", "header points"],
    ["ArrowDown", "r6 made"],
    ["PageDown", "r6 made"],
    ["PageUp", "header points"],
    ["PageUp", "r1 points"],
  ])("%s stays at the edge on %s", (key, from) => {
    expect(press(key, from)).toBe(from);
  });

  it.each([
    ["r1 player", "header player"],
    ["r1 made", "header shots"],
    ["r1 attempted", "header shots"],
    ["r1 fouls", "header fouls"],
  ])("ArrowUp reaches the header of the same column from %s", (from, to) => {
    expect(press("ArrowUp", from)).toBe(to);
  });

  it("ArrowDown returns from the header, to the first half of a pair", () => {
    expect(press("ArrowDown", "header points")).toBe("r1 points");
    expect(press("ArrowDown", "header shots")).toBe("r1 made");
    expect(press("ArrowDown", "header fouls")).toBe("r1 fouls");
  });

  it.each([
    ["PageDown", "r1 fouls", "r4 fouls"],
    ["PageDown", "r4 fouls", "r6 fouls"],
    ["PageDown", "header shots", "r3 made"],
    ["PageUp", "r5 made", "r2 made"],
    ["PageUp", "r2 made", "r1 made"],
  ])("%s moves by the visible rows from %s to %s", (key, from, to) => {
    expect(press(key, from)).toBe(to);
  });

  it("Home and End go to the ends of the row", () => {
    expect(press("Home", "r3 attempted")).toBe("r3 player");
    expect(press("End", "r3 player")).toBe("r3 fouls");
    expect(press("Home", "header shots")).toBe("header player");
    expect(press("End", "header player")).toBe("header fouls");
  });

  it.each(["ctrlKey", "metaKey"] as const)("Home and End with %s go to the ends of the grid", (modifier) => {
    expect(press("Home", "r3 attempted", { [modifier]: true })).toBe("header player");
    expect(press("End", "header player", { [modifier]: true })).toBe("r6 fouls");
  });

  it.each(["Enter", " "])("%j sorts only from the header of a sortable column", (key) => {
    expect(press(key, "header points")).toBe("sort points");
    expect(press(key, "header shots")).toBe("none");
    expect(press(key, "header player")).toBe("none");
    expect(press(key, "r1 points")).toBe("none");
  });

  it.each(["Tab", "Escape", "a", "5", "F2", "Delete"])(
    "leaves %s to the browser in a grid without a cell to edit",
    (key) => {
      expect(press(key, "r1 fouls")).toBe("none");
    },
  );

  it.each(["shiftKey", "altKey", "ctrlKey", "metaKey"] as const)("leaves an arrow with %s to the browser", (modifier) => {
    expect(press("ArrowLeft", "r1 points", { [modifier]: true })).toBe("none");
  });

  it("does nothing for a cell that is no longer there", () => {
    expect(press("ArrowDown", "gone points")).toBe("none");
    expect(press("ArrowDown", "r1 gone")).toBe("none");
  });
});

describe("resolveKey where stats can be entered", () => {
  it.each([
    ["5", "r1 made", "edit r1 made 5"],
    [".", "r1 made", "none"],
    [".", "r1 innings", "edit r1 innings ."],
    [",", "r1 innings", "edit r1 innings ."],
    ["-", "r1 yards", "edit r1 yards -"],
    ["a", "r1 made", "none"],
    ["/", "r1 made", "none"],
    [" ", "r1 made", "none"],
    ["Enter", "r1 made", "edit r1 made null"],
    ["F2", "r1 made", "edit r1 made null"],
    ["Tab", "r1 player", "r1 made"],
    ["Tab", "r1 made", "r1 attempted"],
    ["Tab", "r1 innings", "r1 win"],
    ["Tab", "r1 win", "r2 made"],
    ["Tab", "r2 win", "r4 made"],
    ["Tab", "r3 points", "r4 made"],
    ["Tab", "r4 win", "none"],
    ["ArrowDown", "r2 made", "r3 made"],
    ["ArrowRight", "r1 made", "r1 attempted"],
    ["Home", "r1 made", "r1 player"],
    ["Escape", "r1 made", "release"],
    ["Escape", "r3 points", "release"],
    ["Delete", "r1 made", "set null"],
    ["Backspace", "r1 win", "set null"],
    [" ", "r1 win", "toggle"],
    ["Enter", "r1 win", "toggle"],
    ["y", "r1 win", "set true"],
    ["n", "r1 win", "set null"],
    ["5", "r1 win", "none"],
    ["F2", "r1 win", "none"],
  ])("%j on %s is %s", (key, from, intent) => {
    expect(press(key, from, { on: entry })).toBe(intent);
  });

  it.each([
    ["5", "r1 made", "none"],
    ["Enter", "r1 made", "r2 made"],
    ["Enter", "r2 made", "r4 made"],
    ["Enter", "r4 made", "r4 made"],
    ["Tab", "r1 made", "r1 attempted"],
    ["Tab", "r1 innings", "r1 win"],
    ["Tab", "r4 innings", "r4 win"],
    ["Tab", "r4 win", "leave"],
    ["ArrowUp", "r2 made", "r1 made"],
    ["ArrowDown", "r1 made", "r2 made"],
    ["ArrowLeft", "r1 attempted", "none"],
    ["ArrowRight", "r1 made", "none"],
    ["Home", "r1 made", "none"],
    ["End", "r1 made", "none"],
    ["Delete", "r1 made", "none"],
    ["Backspace", "r1 made", "none"],
    ["Escape", "r1 made", "cancel"],
    ["/", "r1 made", "type over r1 attempted"],
    ["/", "r1 attempted", "none"],
    ["/", "r1 yards", "none"],
  ])("%j while typing in %s is %s", (key, from, intent) => {
    expect(press(key, from, { on: entry, isTyping: true })).toBe(intent);
  });

  it("goes back with Shift", () => {
    const back = { on: entry, shiftKey: true };
    expect(press("Tab", "r4 made", back)).toBe("r2 win");
    expect(press("Tab", "r1 made", back)).toBe("none");
    expect(press("Enter", "r1 made", back)).toBe("edit r1 made null");
    expect(press("Enter", "r4 made", { ...back, isTyping: true })).toBe("r2 made");
    expect(press("Enter", "r1 made", { ...back, isTyping: true })).toBe("r1 made");
  });

  it("leaves Tab to the browser after Escape", () => {
    const released = { on: entry, isTabReleased: true };
    expect(press("Tab", "r1 made", released)).toBe("none");
    expect(press("Tab", "r1 made", { ...released, isTyping: true })).toBe("leave");
  });

  it("a digit with Shift begins typing", () => {
    expect(press("5", "r1 made", { on: entry, shiftKey: true })).toBe("edit r1 made 5");
    expect(press("Y", "r1 win", { on: entry, shiftKey: true })).toBe("set true");
  });

  it("+ and − tap, and − begins a negative number in yards", () => {
    for (const cell of ["r1 made", "r1 attempted", "r1 innings"]) {
      expect(press("+", cell, { on: entry })).toBe("tap 1");
      expect(press("-", cell, { on: entry })).toBe("tap -1");
    }
    expect(press("+", "r1 yards", { on: entry })).toBe("tap 1");
    expect(press("-", "r1 yards", { on: entry })).toBe("edit r1 yards -");
  });

  it("+ with Shift taps", () => {
    expect(press("+", "r1 made", { on: entry, shiftKey: true })).toBe("tap 1");
  });

  it.each(["+", "-"])("%s does nothing on a yes/no, a worked-out stat, another row or while typing", (key) => {
    for (const cell of ["r1 win", "r1 points", "r3 made"]) {
      expect(press(key, cell, { on: entry })).toBe("none");
    }
    expect(press(key, "r1 made", { on: entry, isTyping: true })).toBe("none");
  });

  it.each(["ArrowDown", "ArrowLeft", "PageDown", "Home", "End"])(
    "%s with Shift stays with the browser",
    (key) => {
      expect(press(key, "r1 made", { on: entry, shiftKey: true })).toBe("none");
      expect(press(key, "r1 made", { on: entry, shiftKey: true, isTyping: true })).toBe("none");
    },
  );

  it.each(["ctrlKey", "metaKey", "altKey"] as const)("never enters with %s", (modifier) => {
    for (const key of ["5", "+", "-", "Delete", "Enter", "Tab"]) {
      expect(press(key, "r1 made", { on: entry, [modifier]: true })).toBe("none");
    }
    expect(press("y", "r1 win", { on: entry, [modifier]: true })).toBe("none");
    expect(press("Home", "r1 made", { on: entry, [modifier]: true, isTyping: true })).toBe("none");
  });

  it("Enter and Tab go on typing on a touch screen", () => {
    const typing = { on: entry, isTyping: true, isTouch: true };
    expect(press("Enter", "r2 made", typing)).toBe("edit r4 made null");
    expect(press("Enter", "r4 made", typing)).toBe("r4 made");
    expect(press("Tab", "r1 made", typing)).toBe("edit r1 attempted null");
    expect(press("Tab", "r1 innings", typing)).toBe("r1 win");
    expect(press("Tab", "r1 made", { ...typing, isTyping: false })).toBe("r1 attempted");
  });

  it("stays in the one row of a person who enters their own stats", () => {
    const own = { on: ownRowOnly };
    expect(press("Tab", "r1 player", own)).toBe("r2 made");
    expect(press("Tab", "r2 win", own)).toBe("none");
    expect(press("Tab", "r2 made", { ...own, shiftKey: true })).toBe("none");
    expect(press("Enter", "r2 made", { ...own, isTyping: true })).toBe("r2 made");
    for (const key of ["5", "Enter", "Delete"]) expect(press(key, "r1 made", own)).toBe("none");
  });

  it("changes nothing in the header", () => {
    expect(press("Enter", "header points", { on: entry })).toBe("sort points");
    for (const key of ["Tab", "Escape", "5"]) {
      expect(press(key, "header points", { on: entry })).toBe("none");
    }
  });
});

describe("positions", () => {
  it("translates between a cell and its place, for the header and the rows", () => {
    const cells = [
      [{ rowKey: "header", targetId: "shots" }, { row: 0, index: 2 }],
      [{ rowKey: "r2", targetId: "attempted" }, { row: 2, index: 3 }],
    ] as const;
    for (const [cell, position] of cells) {
      expect(positionOf(matrix, cell)).toEqual(position);
      expect(cellAt(matrix, position)).toEqual(cell);
    }
  });

  it("has no cell outside the grid", () => {
    expect(cellAt(matrix, { row: 7, index: 0 })).toBeNull();
    expect(cellAt(matrix, { row: 0, index: 4 })).toBeNull();
  });
});

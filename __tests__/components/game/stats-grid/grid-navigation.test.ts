import type { GridMatrix } from "@/components/game/stats-grid/grid-layout";
import {
  cellAt,
  type GridKey,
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
    { id: "player", columnId: "player" },
    { id: "points", columnId: "points" },
    { id: "made", columnId: "shots" },
    { id: "attempted", columnId: "shots" },
    { id: "fouls", columnId: "fouls" },
  ],
};

function press(key: string, from: string, modifiers: Partial<GridKey> = {}): string {
  const [rowKey, targetId] = from.split(" ");
  const intent = resolveKey(
    { key, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, ...modifiers },
    { rowKey, targetId },
    matrix,
    3,
  );
  switch (intent.kind) {
    case "move":
      return `${intent.to.rowKey} ${intent.to.targetId}`;
    case "sort":
      return `sort ${intent.columnId}`;
    case "none":
      return "none";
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

  it.each(["Tab", "Escape", "a", "5"])("leaves %s to the browser", (key) => {
    expect(press(key, "r1 points")).toBe("none");
  });

  it.each(["shiftKey", "altKey", "ctrlKey", "metaKey"] as const)("leaves an arrow with %s to the browser", (modifier) => {
    expect(press("ArrowLeft", "r1 points", { [modifier]: true })).toBe("none");
  });

  it("does nothing for a cell that is no longer there", () => {
    expect(press("ArrowDown", "gone points")).toBe("none");
    expect(press("ArrowDown", "r1 gone")).toBe("none");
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

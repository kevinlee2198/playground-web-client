import type { InputKind } from "@/features/stats/definition";
import { allowedText } from "./entered-text";
import { type GridMatrix, HEADER_ROW } from "./grid-layout";

export interface ActiveCell {
  rowKey: string;
  targetId: string;
}

export interface GridPosition {
  row: number;
  index: number;
}

export interface GridKey {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}

export type GridIntent =
  | { kind: "move"; to: ActiveCell }
  | { kind: "sort"; columnId: string }
  | { kind: "edit"; to: ActiveCell; text: string | null }
  | { kind: "typeOver"; to: ActiveCell }
  | { kind: "set"; value: true | null }
  | { kind: "tap"; by: 1 | -1 }
  | { kind: "toggle" }
  | { kind: "cancel" }
  | { kind: "release" }
  | { kind: "leave" }
  | { kind: "none" };

export interface KeyContext {
  visibleRows: number;
  isTyping: boolean;
  isTabReleased: boolean;
  isTouch: boolean;
}

const NONE: GridIntent = { kind: "none" };

export function positionOf(
  { rowKeys, header, body }: GridMatrix,
  { rowKey, targetId }: ActiveCell,
): GridPosition | null {
  const row = rowKey === HEADER_ROW ? 0 : rowKeys.indexOf(rowKey) + 1;
  if (row === 0 && rowKey !== HEADER_ROW) return null;
  const index = (row === 0 ? header : body).findIndex(({ id }) => id === targetId);
  return index === -1 ? null : { row, index };
}

export function cellAt(
  { rowKeys, header, body }: GridMatrix,
  { row, index }: GridPosition,
): ActiveCell | null {
  const target = (row === 0 ? header : body).at(index);
  const rowKey = row === 0 ? HEADER_ROW : rowKeys.at(row - 1);
  return target && rowKey !== undefined ? { rowKey, targetId: target.id } : null;
}

export function inputAt(
  { editableRows, body }: GridMatrix,
  { rowKey, targetId }: ActiveCell,
): InputKind | null {
  const target = editableRows.has(rowKey) ? body.find(({ id }) => id === targetId) : undefined;
  return target?.input ?? null;
}

function nextEditableCell(
  matrix: GridMatrix,
  { row, index }: GridPosition,
  step: number,
): ActiveCell | null {
  const width = matrix.body.length;
  const count = matrix.rowKeys.length * width;
  for (let place = (row - 1) * width + index + step; place >= 0 && place < count; place += step) {
    const cell = cellAt(matrix, { row: Math.floor(place / width) + 1, index: place % width });
    if (cell && inputAt(matrix, cell)) return cell;
  }
  return null;
}

function indexInRow({ header, body }: GridMatrix, from: GridPosition, row: number): number {
  if (from.row > 0 === row > 0) return from.index;
  if (row === 0) return header.findIndex(({ id }) => id === body[from.index].columnId);
  return body.findIndex(({ columnId }) => columnId === header[from.index].id);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function resolveEntryKey(
  { key, shiftKey }: GridKey,
  active: ActiveCell,
  from: GridPosition,
  matrix: GridMatrix,
  { isTyping, isTabReleased, isTouch }: KeyContext,
): GridIntent | null {
  if (from.row === 0 || matrix.editableRows.size === 0) return null;

  const step = shiftKey ? -1 : 1;
  const goOnTo = (to: ActiveCell): GridIntent =>
    isTyping && isTouch && inputAt(matrix, to) !== "flag"
      ? { kind: "edit", to, text: null }
      : { kind: "move", to };

  if (key === "Tab") {
    const to = isTabReleased ? null : nextEditableCell(matrix, from, step);
    if (to) return goOnTo(to);
    return isTyping ? { kind: "leave" } : NONE;
  }

  if (isTyping) {
    switch (key) {
      case "Enter": {
        const to = nextEditableCell(matrix, from, step * matrix.body.length);
        return to ? goOnTo(to) : { kind: "move", to: active };
      }
      case "Escape":
        return { kind: "cancel" };
      case "/": {
        const { columnId } = matrix.body[from.index];
        const next = matrix.body.at(from.index + 1);
        return next?.columnId === columnId
          ? { kind: "typeOver", to: { rowKey: active.rowKey, targetId: next.id } }
          : NONE;
      }
      case "ArrowUp":
      case "ArrowDown":
      case "PageUp":
      case "PageDown":
        return null;
      default:
        return NONE;
    }
  }

  if (key === "Escape") return { kind: "release" };

  const input = inputAt(matrix, active);
  if (input === null) return null;
  if (key === "Delete" || key === "Backspace") return { kind: "set", value: null };

  if (input === "flag") {
    switch (key.toLowerCase()) {
      case "enter":
      case " ":
        return { kind: "toggle" };
      case "y":
        return { kind: "set", value: true };
      case "n":
        return { kind: "set", value: null };
      default:
        return null;
    }
  }

  if (key === "Enter" || key === "F2") return { kind: "edit", to: active, text: null };
  if (key === "+") return { kind: "tap", by: 1 };
  if (key === "-" && input !== "signedYards") return { kind: "tap", by: -1 };
  const text = key.length === 1 ? allowedText(key, input) : "";
  return text === "" ? null : { kind: "edit", to: active, text };
}

export function resolveKey(
  pressed: GridKey,
  active: ActiveCell,
  matrix: GridMatrix,
  context: KeyContext,
): GridIntent {
  const { key, ctrlKey, metaKey, shiftKey, altKey } = pressed;
  const { visibleRows, isTyping } = context;
  const from = positionOf(matrix, active);
  if (from === null || altKey) return NONE;

  const isCommand = ctrlKey || metaKey;
  if (isCommand && isTyping) return NONE;
  const entry = isCommand ? null : resolveEntryKey(pressed, active, from, matrix, context);
  if (entry) return entry;
  if (shiftKey) return NONE;

  const lastRow = matrix.rowKeys.length;
  const lastIndexOf = (row: number) => (row === 0 ? matrix.header : matrix.body).length - 1;

  const moveTo = (row: number, index: number): GridIntent => {
    const to = cellAt(matrix, { row, index: clamp(index, 0, lastIndexOf(row)) });
    return to === null ? NONE : { kind: "move", to };
  };
  const moveToRow = (row: number, firstRow = 0) => {
    const target = clamp(row, firstRow, lastRow);
    return moveTo(target, indexInRow(matrix, from, target));
  };

  if (isCommand) {
    if (key === "Home") return moveTo(0, 0);
    if (key === "End") return moveTo(lastRow, lastIndexOf(lastRow));
    return NONE;
  }

  switch (key) {
    case "ArrowLeft":
      return moveTo(from.row, from.index - 1);
    case "ArrowRight":
      return moveTo(from.row, from.index + 1);
    case "ArrowUp":
      return moveToRow(from.row - 1);
    case "ArrowDown":
      return moveToRow(from.row + 1);
    case "PageUp":
      return moveToRow(from.row - visibleRows, Math.min(from.row, 1));
    case "PageDown":
      return moveToRow(from.row + visibleRows);
    case "Home":
      return moveTo(from.row, 0);
    case "End":
      return moveTo(from.row, lastIndexOf(from.row));
    case "Enter":
    case " ": {
      const column = from.row === 0 ? matrix.header[from.index] : null;
      return column?.sortable ? { kind: "sort", columnId: column.id } : NONE;
    }
    default:
      return NONE;
  }
}

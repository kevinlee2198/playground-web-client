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
  | { kind: "none" };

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

function indexInRow({ header, body }: GridMatrix, from: GridPosition, row: number): number {
  if (from.row > 0 === row > 0) return from.index;
  if (row === 0) return header.findIndex(({ id }) => id === body[from.index].columnId);
  return body.findIndex(({ columnId }) => columnId === header[from.index].id);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

export function resolveKey(
  { key, ctrlKey, metaKey, shiftKey, altKey }: GridKey,
  active: ActiveCell,
  matrix: GridMatrix,
  visibleRows: number,
): GridIntent {
  const from = positionOf(matrix, active);
  if (from === null || shiftKey || altKey) return NONE;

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

  if (ctrlKey || metaKey) {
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

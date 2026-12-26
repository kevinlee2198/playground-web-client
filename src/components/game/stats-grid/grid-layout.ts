import {
  columnLabel,
  flagStat,
  type FlagStatKey,
  formatStat,
  type InputKind,
  inputOf,
  type NumberFormatter,
  numberStat,
  type NumberStatKey,
  type StatColumn,
  type StatFormat,
  type StatLabel,
  type StatName,
  type StatsDefinition,
} from "@/lib/stats/definition";
import { type CellState, type Entering, shownOf } from "./entering";

export const HEADER_ROW = "header";
export const PLAYER_COLUMN = "player";

export const STATE_TEXT = {
  saving: "common.pending.saving",
  saved: "stats.grid.state.saved",
  notSaved: "stats.grid.state.notSaved",
} as const satisfies Record<CellState, string>;

const TICK = "✓";

export interface GridColumn<T> {
  id: StatLabel;
  sortKey: NumberStatKey<T> | null;
  span: 1 | 2;
}

interface TargetBase {
  id: StatName;
  columnId: StatLabel;
  input: InputKind | null;
}

interface FlagTarget<T> extends TargetBase {
  kind: "flag";
  key: FlagStatKey<T>;
}

interface NumberTarget<T> extends TargetBase {
  kind: "number";
  valueOf: (row: T) => number | null;
  format?: StatFormat;
}

interface PairTarget<T> extends TargetBase {
  kind: "made" | "attempted";
  key: NumberStatKey<T>;
  otherKey: NumberStatKey<T>;
}

export type GridTarget<T> = FlagTarget<T> | NumberTarget<T> | PairTarget<T>;

export interface GridLayout<T> {
  columns: GridColumn<T>[];
  targets: GridTarget<T>[];
}

export interface GridMatrix {
  rowKeys: readonly string[];
  header: readonly { id: string; sortable: boolean }[];
  body: readonly { id: string; columnId: string; input: InputKind | null }[];
  editableRows: ReadonlySet<string>;
}

function targetsOf<T>(
  definition: StatsDefinition<T>,
  column: StatColumn<T>,
): GridTarget<T>[] {
  const columnId = columnLabel(column);
  const base = { id: columnId, columnId };
  switch (column.kind) {
    case "field": {
      const { key, format } = column;
      return [
        {
          ...base,
          kind: "number",
          valueOf: (row) => numberStat<T>(row, key),
          format,
          input: inputOf<T>(definition, key),
        },
      ];
    }
    case "flag":
      return [{ ...base, kind: "flag", key: column.key, input: inputOf<T>(definition, column.key) }];
    case "computed":
      return [
        { ...base, kind: "number", valueOf: column.value, format: column.format, input: null },
      ];
    case "madeAttempted": {
      const { made, attempted } = column;
      const madeInput = inputOf<T>(definition, made);
      const attemptedInput = inputOf<T>(definition, attempted);
      const editable = madeInput !== null && attemptedInput !== null;
      return [
        {
          kind: "made",
          id: made,
          columnId,
          key: made,
          otherKey: attempted,
          input: editable ? madeInput : null,
        },
        {
          kind: "attempted",
          id: attempted,
          columnId,
          key: attempted,
          otherKey: made,
          input: editable ? attemptedInput : null,
        },
      ];
    }
  }
}

export function gridLayout<T>(definition: StatsDefinition<T>): GridLayout<T> {
  const columns: readonly StatColumn<T>[] = definition.columns;
  return {
    columns: columns.map((column) => ({
      id: columnLabel(column),
      sortKey: column.kind === "field" && column.highlight === true ? column.key : null,
      span: column.kind === "madeAttempted" ? 2 : 1,
    })),
    targets: columns.flatMap((column) => targetsOf(definition, column)),
  };
}

export function gridMatrix<T>(
  { columns, targets }: GridLayout<T>,
  rowKeys: readonly string[],
  editableRows: ReadonlySet<string>,
): GridMatrix {
  return {
    rowKeys,
    editableRows,
    header: [
      { id: PLAYER_COLUMN, sortable: false },
      ...columns.map(({ id, sortKey }) => ({ id, sortable: sortKey !== null })),
    ],
    body: [
      { id: PLAYER_COLUMN, columnId: PLAYER_COLUMN, input: null },
      ...targets.map(({ id, columnId, input }) => ({ id, columnId, input })),
    ],
  };
}

export function isEditableTarget(
  row: { canEdit: boolean },
  target: { input: InputKind | null },
): boolean {
  return row.canEdit && target.input !== null;
}

export function enteredRow<T>(
  { inputs }: Pick<StatsDefinition<T>, "inputs">,
  server: T | null,
  { unsaved, request }: Entering,
): T {
  const empty = Object.fromEntries(Object.keys(inputs).map((field) => [field, null]));
  const entries = [...Object.values(request?.entries ?? {}), ...Object.values(unsaved)];
  return Object.assign(empty, server, ...entries.map(shownOf)) as T;
}

function hasPairValue<T>({ key, otherKey }: PairTarget<T>, stats: T): boolean {
  return numberStat(stats, key) !== null || numberStat(stats, otherKey) !== null;
}

export function showsSlash<T>(target: GridTarget<T>, stats: T | null): boolean {
  return target.kind === "made" && stats !== null && hasPairValue(target, stats);
}

export function targetText<T>(
  target: GridTarget<T>,
  stats: T | null,
  formatter: NumberFormatter,
  isEditable: boolean,
): string {
  if (stats === null) return "";
  switch (target.kind) {
    case "flag":
      return flagStat(stats, target.key) === true ? TICK : "";
    case "number": {
      const value = target.valueOf(stats);
      return value === null ? "" : formatStat(value, target.format, formatter);
    }
    case "made":
    case "attempted": {
      const value = numberStat(stats, target.key);
      const isEmpty = value === null && (isEditable || !hasPairValue(target, stats));
      return isEmpty ? "" : formatStat(value ?? 0, undefined, formatter);
    }
  }
}

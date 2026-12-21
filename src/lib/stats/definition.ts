import type { StatsNode } from "@/lib/types/stats/base";

type NullableKeysOf<T, V> = {
  [K in keyof T]-?: null extends T[K]
    ? NonNullable<T[K]> extends V
      ? K
      : never
    : never;
}[keyof T] &
  string;

export type NumberStatKey<T> = NullableKeysOf<T, number>;
export type FlagStatKey<T> = NullableKeysOf<T, boolean>;

type StatFormat =
  | { style: "percent" }
  | { style: "decimal"; digits: number };

interface FieldColumn<N extends string> {
  kind: "field";
  key: N;
  format?: StatFormat;
  highlight?: true;
}

interface FlagColumn<F extends string> {
  kind: "flag";
  key: F;
}

interface MadeAttemptedColumn<N extends string> {
  kind: "madeAttempted";
  label: string;
  made: N;
  attempted: N;
}

export interface ComputedColumn<T> {
  kind: "computed";
  label: string;
  value: (row: T) => number | null;
  format?: StatFormat;
}

type NumberColumn<T, N extends string> =
  | FieldColumn<N>
  | MadeAttemptedColumn<N>
  | ComputedColumn<T>;

export type StatColumn<T, N extends string, F extends string> =
  | NumberColumn<T, N>
  | FlagColumn<F>;

export interface StatsDefinition<
  T,
  N extends string = NumberStatKey<T>,
  F extends string = FlagStatKey<T>,
> {
  namespace: string;
  columns: readonly StatColumn<T, N, F>[];
  defaultSort: N | null;
}

export type StatsRow<N extends string, F extends string> = StatsNode &
  Record<N, number | null> &
  Record<F, boolean | null>;

export interface NumberFormatter {
  number(
    value: number,
    options: {
      style?: "percent";
      minimumFractionDigits?: number;
      maximumFractionDigits?: number;
    },
  ): string;
}

export function columnLabel<T, N extends string, F extends string>(
  column: StatColumn<T, N, F>,
): string {
  return column.kind === "field" || column.kind === "flag"
    ? column.key
    : column.label;
}

export function ratio(
  numerator: number | null,
  denominator: number | null,
): number | null {
  if (numerator == null || denominator == null || denominator === 0) {
    return null;
  }
  return numerator / denominator;
}

export function ratioColumn<K extends string>(
  label: string,
  numerator: K,
  denominator: K,
  format: StatFormat,
): ComputedColumn<Record<K, number | null>> {
  return {
    kind: "computed",
    label,
    value: (row) => ratio(row[numerator], row[denominator]),
    format,
  };
}

function formatNumber(
  value: number,
  format: StatFormat | undefined,
  formatter: NumberFormatter,
): string {
  if (format === undefined) return String(value);
  if (format.style === "percent") {
    return formatter.number(value, {
      style: "percent",
      maximumFractionDigits: 1,
    });
  }
  return formatter.number(value, {
    minimumFractionDigits: format.digits,
    maximumFractionDigits: format.digits,
  });
}

export function statText<N extends string, T extends Record<N, number | null>>(
  column: NumberColumn<T, N>,
  row: T,
  formatter: NumberFormatter,
): string | null {
  switch (column.kind) {
    case "field": {
      const value = row[column.key];
      return value == null ? null : formatNumber(value, column.format, formatter);
    }
    case "madeAttempted": {
      const made = row[column.made];
      const attempted = row[column.attempted];
      if (made == null && attempted == null) return null;
      return `${made ?? 0}/${attempted ?? 0}`;
    }
    case "computed": {
      const value = column.value(row);
      return value == null ? null : formatNumber(value, column.format, formatter);
    }
  }
}

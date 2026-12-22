import type { StatCategoryKey } from "@/lib/stats/categories";
import type {
  MessageKeys,
  Messages,
  NestedKeyOf,
  NestedValueOf,
} from "next-intl";

type StatsNamespace = `game.stats.${
  | "basketball"
  | "pickleball"
  | "tennis"
  | "volleyball"
  | `baseball.${"batting" | "pitching" | "fielding"}`
  | `football.${"offensive" | "defensive" | "specialTeams"}`}`;

type LabelsIn<Section> = MessageKeys<Section, NestedKeyOf<Section>>;

type StatLabel = {
  [Namespace in StatsNamespace]: LabelsIn<NestedValueOf<Messages, Namespace>>;
};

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

interface FieldColumn<T, L extends string> {
  kind: "field";
  key: NumberStatKey<T> & L;
  format?: StatFormat;
  highlight?: true;
}

interface FlagColumn<T, L extends string> {
  kind: "flag";
  key: FlagStatKey<T> & L;
}

interface MadeAttemptedColumn<T, L extends string> {
  kind: "madeAttempted";
  label: L;
  made: NumberStatKey<T>;
  attempted: NumberStatKey<T>;
}

export interface ComputedColumn<T, L extends string> {
  kind: "computed";
  label: L;
  value: (row: T) => number | null;
  format?: StatFormat;
}

type NumberColumn<T, L extends string> =
  | FieldColumn<T, L>
  | MadeAttemptedColumn<T, L>
  | ComputedColumn<T, L>;

export type StatColumn<T, L extends string = StatLabel[StatsNamespace]> =
  | NumberColumn<T, L>
  | FlagColumn<T, L>;

export type InputKind = "count" | "signedYards" | "innings" | "flag";

type StatInputs<T> = Readonly<
  Partial<
    Record<NumberStatKey<T>, Exclude<InputKind, "flag">> &
      Record<FlagStatKey<T>, "flag">
  >
>;

export type StatRuleCode =
  | "MADE_EXCEEDS_ATTEMPTED"
  | "ATTACKS_EXCEED_ATTEMPTS"
  | "HITS_EXCEED_AT_BATS"
  | "EXTRA_BASE_HITS_EXCEED_HITS"
  | "EARNED_RUNS_EXCEED_RUNS"
  | "FUMBLES_LOST_EXCEED_FUMBLES"
  | "RECEPTIONS_EXCEED_TARGETS"
  | "MORE_THAN_ONE_DECISION";

interface NotMoreRule<N extends string> {
  kind: "notMore";
  parts: readonly N[];
  limit: N;
  code: Exclude<StatRuleCode, "MORE_THAN_ONE_DECISION">;
}

interface AtMostOneRule<F extends string> {
  kind: "atMostOne";
  flags: readonly F[];
  code: "MORE_THAN_ONE_DECISION";
}

export type StatRule<T> =
  | NotMoreRule<NumberStatKey<T>>
  | AtMostOneRule<FlagStatKey<T>>;

export type StatsDefinition<T> = {
  [Namespace in StatsNamespace]: {
    category: StatCategoryKey;
    namespace: Namespace;
    columns: readonly StatColumn<T, StatLabel[Namespace]>[];
    inputs: StatInputs<T>;
    rules: readonly StatRule<T>[];
    defaultSort: NumberStatKey<T> | null;
  };
}[StatsNamespace];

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

type LabelledColumn =
  | { key: StatLabel[StatsNamespace] }
  | { label: StatLabel[StatsNamespace] };

export function columnLabel(column: LabelledColumn): StatLabel[StatsNamespace] {
  return "key" in column ? column.key : column.label;
}

export function numberStat<T>(row: T, key: NumberStatKey<T>): number | null {
  return row[key] as number | null;
}

export function flagStat<T>(row: T, key: FlagStatKey<T>): boolean | null {
  return row[key] as boolean | null;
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

export function ratioColumn<L extends string, K extends string>(
  label: L,
  numerator: K,
  denominator: K,
  format: StatFormat,
): ComputedColumn<Record<K, number | null>, L> {
  return {
    kind: "computed",
    label,
    value: (row) => ratio(row[numerator], row[denominator]),
    format,
  };
}

export function pairRules<N extends string>(
  ...pairs: (readonly [made: N, attempted: N])[]
): NotMoreRule<N>[] {
  return pairs.map(([made, attempted]) => ({
    kind: "notMore",
    parts: [made],
    limit: attempted,
    code: "MADE_EXCEEDS_ATTEMPTED",
  }));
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

export function statText<T>(
  column: NumberColumn<T, string>,
  row: T,
  formatter: NumberFormatter,
): string | null {
  switch (column.kind) {
    case "field": {
      const value = numberStat(row, column.key);
      return value == null ? null : formatNumber(value, column.format, formatter);
    }
    case "madeAttempted": {
      const made = numberStat(row, column.made);
      const attempted = numberStat(row, column.attempted);
      if (made == null && attempted == null) return null;
      return `${made ?? 0}/${attempted ?? 0}`;
    }
    case "computed": {
      const value = column.value(row);
      return value == null ? null : formatNumber(value, column.format, formatter);
    }
  }
}

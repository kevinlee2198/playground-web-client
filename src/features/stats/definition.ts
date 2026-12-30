import type { StatCategoryKey } from "@/features/stats/categories";
import type {
  MessageKeys,
  Messages,
  NestedKeyOf,
  NestedValueOf,
} from "next-intl";

const MINUS = "\u2212";

type StatsNamespace =
  | "basketball"
  | "pickleball"
  | "tennis"
  | "volleyball"
  | "soccer"
  | `baseball.${"batting" | "pitching" | "fielding"}`
  | `football.${"offensive" | "defensive" | "specialTeams"}`;

type LabelsIn<Section> = MessageKeys<Section, NestedKeyOf<Section>>;

type StatNames = {
  [Namespace in StatsNamespace]: LabelsIn<
    NestedValueOf<Messages, `stats.names.${Namespace}`>
  >;
};

type StatLabels = {
  [Namespace in StatsNamespace]: LabelsIn<NestedValueOf<Messages, `stats.${Namespace}`>> &
    StatNames[Namespace];
};

export type StatName = StatNames[StatsNamespace];
export type StatLabel = StatLabels[StatsNamespace];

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

export type StatFormat =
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

interface MadeAttemptedColumn<T, L extends string, N extends string> {
  kind: "madeAttempted";
  label: L;
  made: NumberStatKey<T> & N;
  attempted: NumberStatKey<T> & N;
}

export interface ComputedColumn<T, L extends string> {
  kind: "computed";
  label: L;
  value: (row: T) => number | null;
  format?: StatFormat;
}

export type StatColumn<T, L extends string = StatLabel, N extends string = StatName> =
  | FieldColumn<T, L>
  | FlagColumn<T, L>
  | MadeAttemptedColumn<T, L, N>
  | ComputedColumn<T, L>;

export type InputKind = "count" | "signedYards" | "innings" | "flag";

type StatInputs<T> = Readonly<
  Partial<
    Record<NumberStatKey<T>, Exclude<InputKind, "flag">> &
      Record<FlagStatKey<T>, "flag">
  >
>;

interface NotMoreRule<N extends string> {
  kind: "notMore";
  parts: readonly N[];
  limit: N;
}

interface AtMostOneRule<F extends string> {
  kind: "atMostOne";
  flags: readonly F[];
}

export type AnyStatRule = NotMoreRule<string> | AtMostOneRule<string>;

export type StatRule<T> =
  | NotMoreRule<NumberStatKey<T>>
  | AtMostOneRule<FlagStatKey<T>>;

export type StatsDefinition<T> = {
  [Namespace in StatsNamespace]: {
    category: StatCategoryKey;
    namespace: Namespace;
    columns: readonly StatColumn<T, StatLabels[Namespace], StatNames[Namespace]>[];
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

type LabelledColumn = { key: StatLabel } | { label: StatLabel };

export function columnLabel(column: LabelledColumn): StatLabel {
  return "key" in column ? column.key : column.label;
}

export function numberStat<T>(row: T, key: NumberStatKey<T>): number | null {
  return row[key] as number | null;
}

export function flagStat<T>(row: T, key: FlagStatKey<T>): boolean | null {
  return row[key] as boolean | null;
}

export function inputOf<T>(
  { inputs }: Pick<StatsDefinition<T>, "inputs">,
  key: NumberStatKey<T> | FlagStatKey<T>,
): InputKind | null {
  return (inputs[key] as InputKind | undefined) ?? null;
}

export type PairColumn =
  | { kind: "madeAttempted"; made: string; attempted: string }
  | { kind: Exclude<StatColumn<never>["kind"], "madeAttempted"> };

export function attemptedOf(
  { columns }: { columns: readonly PairColumn[] },
  made: string,
): string | null {
  for (const column of columns) {
    if (column.kind === "madeAttempted" && column.made === made) return column.attempted;
  }
  return null;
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
  }));
}

function formatPositive(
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

export function formatStat(
  value: number,
  format: StatFormat | undefined,
  formatter: NumberFormatter,
): string {
  const text = formatPositive(Math.abs(value), format, formatter);
  return value < 0 ? `${MINUS}${text}` : text;
}

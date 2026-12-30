import {
  type AnyStatRule,
  attemptedOf,
  type InputKind,
  type PairColumn,
} from "@/features/stats/definition";

export type CellValue = number | boolean | null;

export interface Entry {
  shown: CellValue;
  send: { set: CellValue } | { add: number };
}

export type RowEntries = Readonly<Record<string, Entry>>;
export type Entries = Readonly<Record<string, RowEntries>>;

export interface SaveRequest {
  id: string;
  entries: Entries;
  state: "sending" | "noAnswer" | "refused";
}

export interface Entering {
  unsaved: Entries;
  request: SaveRequest | null;
}

export type CellState = "saving" | "saved" | "notSaved";
export type CellProblem = "range" | "innings" | AnyStatRule;
export type StatValues = Readonly<Record<string, CellValue>>;
export type RowRules = {
  inputs: Readonly<Partial<Record<string, InputKind>>>;
  rules: readonly AnyStatRule[];
};

export const NOTHING_ENTERED: Entering = { unsaved: {}, request: null };

export const LIMITS = {
  count: { min: 0, max: 999 },
  signedYards: { min: -99, max: 999 },
  innings: { min: 0, max: 999 },
} as const;

export type NumberKind = keyof typeof LIMITS;

export function isNumberKind(input: InputKind | null): input is NumberKind {
  return input !== null && input !== "flag";
}

const OUTS = 3;

function added(value: number, by: number, kind: NumberKind): number {
  if (kind !== "innings") return value + by;
  const outs = Math.trunc(value) * OUTS + Math.round((value % 1) * 10) + by;
  return Math.trunc(outs / OUTS) + (outs % OUTS) / 10;
}

function isInRange(value: number, kind: NumberKind): boolean {
  return value >= LIMITS[kind].min && value <= LIMITS[kind].max;
}

function problemOfValue(value: CellValue, kind: InputKind): CellProblem | null {
  if (typeof value !== "number" || kind === "flag") return null;
  if (!isInRange(value, kind)) return "range";
  const isOuts = [0, 1, 2].includes(Number(((value % 1) * 10).toFixed(6)));
  return kind === "innings" && !isOuts ? "innings" : null;
}

export function tapped(shown: CellValue, by: 1 | -1, kind: InputKind): Entry | null {
  if (kind === "flag") return null;
  const next = added(Number(shown ?? 0), by, kind);
  return isInRange(next, kind) ? { shown: next, send: { add: by } } : null;
}

function together(older: Entry | undefined, newer: Entry): Entry | null {
  if (!older || "set" in newer.send) return newer;
  if ("set" in older.send) return { shown: newer.shown, send: { set: newer.shown } };
  const add = older.send.add + newer.send.add;
  return add === 0 ? null : { shown: newer.shown, send: { add } };
}

export function withEntry(entries: Entries, athleteId: string, field: string, entry: Entry): Entries {
  const { [field]: older, ...others } = entries[athleteId] ?? {};
  const { [athleteId]: _row, ...otherRows } = entries;
  const merged = together(older, entry);
  const row = merged ? { ...others, [field]: merged } : others;
  return Object.keys(row).length > 0 ? { ...otherRows, [athleteId]: row } : otherRows;
}

export function withRow(entries: Entries, athleteId: string, row: RowEntries): Entries {
  let entered = entries;
  for (const [field, entry] of Object.entries(row)) {
    entered = withEntry(entered, athleteId, field, entry);
  }
  return entered;
}

export function unsent({ unsaved, request }: Entering): Entering {
  let entries = request?.entries ?? {};
  for (const [athleteId, row] of Object.entries(unsaved)) {
    entries = withRow(entries, athleteId, row);
  }
  return { unsaved: entries, request: null };
}

export function applied(
  row: StatValues | null,
  entries: RowEntries,
  inputs: RowRules["inputs"],
): StatValues {
  const values = Object.entries(entries).map(([field, { send }]) => {
    if ("set" in send) return [field, send.set];
    const kind = inputs[field] as NumberKind;
    return [field, added(Number(row?.[field] ?? 0), send.add, kind)];
  });
  return { ...row, ...Object.fromEntries(values) };
}

interface PossibleRules extends Pick<RowRules, "inputs"> {
  columns: readonly PairColumn[];
}

function withoutImpossible(
  row: RowEntries,
  values: StatValues,
  { inputs, columns }: PossibleRules,
): RowEntries {
  const isPossible = (field: string, { send }: Entry) =>
    "set" in send || isInRange(Number(values[field]), inputs[field] as NumberKind);
  const possible = Object.fromEntries(
    Object.entries(row).filter(([field, entry]) => isPossible(field, entry)),
  );
  for (const [made, { send }] of Object.entries(without(row, possible))) {
    const attempted = attemptedOf({ columns }, made);
    const attempt = attempted === null ? undefined : possible[attempted];
    if (attempted === null || !attempt || "set" in send || "set" in attempt.send) continue;
    const back = -send.add;
    const others = together(attempt, { shown: Number(attempt.shown) + back, send: { add: back } });
    if (others) possible[attempted] = others;
    else delete possible[attempted];
  }
  return possible;
}

export function possibleOf(
  entries: Entries,
  rowOf: (athleteId: string) => StatValues | null,
  rules: PossibleRules,
): Entries {
  const rows = Object.entries(entries).map(([athleteId, row]) => {
    const values = applied(rowOf(athleteId), row, rules.inputs);
    return [athleteId, withoutImpossible(row, values, rules)] as const;
  });
  return Object.fromEntries(rows.filter(([, row]) => Object.keys(row).length > 0));
}

export function shownOf(entries: RowEntries): StatValues {
  return Object.fromEntries(Object.entries(entries).map(([field, { shown }]) => [field, shown]));
}

function fieldsOf(rule: AnyStatRule): readonly string[] {
  return rule.kind === "notMore" ? [...rule.parts, rule.limit] : rule.flags;
}

function isBroken(rule: AnyStatRule, row: StatValues): boolean {
  const parts = rule.kind === "notMore" ? rule.parts : rule.flags;
  const total = parts.reduce((sum, field) => sum + Number(row[field] ?? 0), 0);
  const limit = rule.kind === "notMore" ? row[rule.limit] : 1;
  return limit != null && total > Number(limit);
}

export function problemsOf(
  { inputs, rules }: RowRules,
  row: StatValues | null,
  entries: RowEntries,
): Readonly<Record<string, CellProblem>> {
  const values = applied(row, entries, inputs);
  const problems: Record<string, CellProblem> = {};
  for (const field of Object.keys(entries)) {
    const problem = problemOfValue(values[field], inputs[field]!);
    if (problem) problems[field] = problem;
  }
  for (;;) {
    const fine = without(entries, problems);
    const result = applied(row, fine, inputs);
    const held = rules
      .filter((rule) => isBroken(rule, result))
      .flatMap((rule) =>
        fieldsOf(rule)
          .filter((field) => field in fine)
          .map((field) => [field, rule] as const),
      );
    if (held.length === 0) return problems;
    Object.assign(problems, Object.fromEntries(held));
  }
}

function without(entries: RowEntries, fields: Readonly<Record<string, unknown>>): RowEntries {
  return Object.fromEntries(Object.entries(entries).filter(([field]) => !(field in fields)));
}

export function nextRequest(
  entering: Entering,
  id: string,
  problemsIn: (athleteId: string, entries: RowEntries) => Readonly<Record<string, CellProblem>>,
): Entering {
  const held: Record<string, RowEntries> = {};
  const ready: Record<string, RowEntries> = {};
  for (const [athleteId, row] of Object.entries(entering.unsaved)) {
    const good = without(row, problemsIn(athleteId, row));
    const bad = without(row, good);
    if (Object.keys(bad).length > 0) held[athleteId] = bad;
    if (Object.keys(good).length > 0) ready[athleteId] = good;
  }
  return Object.keys(ready).length === 0
    ? entering
    : { unsaved: held, request: { id, entries: ready, state: "sending" } };
}

export function onlyOf(entries: Entries, athleteIds: ReadonlySet<string>): Entries {
  return Object.fromEntries(Object.entries(entries).filter(([athleteId]) => athleteIds.has(athleteId)));
}

export function cellState(
  { unsaved, request }: Entering,
  athleteId: string,
  field: string,
  problem: CellProblem | undefined,
): CellState {
  const isWaiting = request !== null && request.state !== "sending";
  if (unsaved[athleteId]?.[field]) return isWaiting || problem ? "notSaved" : "saving";
  if (request?.entries[athleteId]?.[field]) return isWaiting ? "notSaved" : "saving";
  return "saved";
}

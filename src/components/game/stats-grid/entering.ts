import type { AnyStatRule, InputKind } from "@/lib/stats/definition";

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

type NumberKind = keyof typeof LIMITS;

const OUTS = 3;

function added(value: number, by: number, kind: NumberKind): number {
  if (kind !== "innings") return value + by;
  const outs = Math.trunc(value) * OUTS + Math.round((value % 1) * 10) + by;
  return Math.trunc(outs / OUTS) + (outs % OUTS) / 10;
}

function isInRange(value: number, kind: NumberKind): boolean {
  return value >= LIMITS[kind].min && value <= LIMITS[kind].max;
}

function problemOfValue(value: CellValue | undefined, kind: InputKind): CellProblem | null {
  if (typeof value !== "number" || kind === "flag") return null;
  if (kind === "innings" && ![0, 1, 2].includes(Number(((value % 1) * 10).toFixed(6)))) {
    return "innings";
  }
  return isInRange(value, kind) ? null : "range";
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

export function withEntry(entries: Entries, userId: string, field: string, entry: Entry): Entries {
  const { [field]: older, ...others } = entries[userId] ?? {};
  const { [userId]: _row, ...otherRows } = entries;
  const merged = together(older, entry);
  const row = merged ? { ...others, [field]: merged } : others;
  return Object.keys(row).length > 0 ? { ...otherRows, [userId]: row } : otherRows;
}

export function unsent({ unsaved, request }: Entering): Entering {
  let entries = request?.entries ?? {};
  for (const [userId, row] of Object.entries(unsaved)) {
    for (const [field, entry] of Object.entries(row)) {
      entries = withEntry(entries, userId, field, entry);
    }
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
    const fine = withoutProblems(entries, problems);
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

function withoutProblems(
  entries: RowEntries,
  problems: Readonly<Record<string, CellProblem>>,
): RowEntries {
  return Object.fromEntries(Object.entries(entries).filter(([field]) => !(field in problems)));
}

export function nextRequest(
  entering: Entering,
  id: string,
  problemsIn: (userId: string, entries: RowEntries) => Readonly<Record<string, CellProblem>>,
): Entering {
  const held: Record<string, RowEntries> = {};
  const ready: Record<string, RowEntries> = {};
  for (const [userId, row] of Object.entries(entering.unsaved)) {
    const problems = problemsIn(userId, row);
    const [bad, good] = [true, false].map((isHeld) =>
      Object.fromEntries(Object.entries(row).filter(([field]) => field in problems === isHeld)),
    );
    if (Object.keys(bad).length > 0) held[userId] = bad;
    if (Object.keys(good).length > 0) ready[userId] = good;
  }
  return Object.keys(ready).length === 0
    ? entering
    : { unsaved: held, request: { id, entries: ready, state: "sending" } };
}

export function onlyOf(entries: Entries, userIds: ReadonlySet<string>): Entries {
  return Object.fromEntries(Object.entries(entries).filter(([userId]) => userIds.has(userId)));
}

export function cellState(
  { unsaved, request }: Entering,
  userId: string,
  field: string,
  problem: CellProblem | undefined,
): CellState {
  const isWaiting = request !== null && request.state !== "sending";
  if (unsaved[userId]?.[field]) return isWaiting || problem ? "notSaved" : "saving";
  if (request?.entries[userId]?.[field]) return isWaiting ? "notSaved" : "saving";
  return "saved";
}

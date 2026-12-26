import { STAT_CATEGORIES, type StatCategoryKey, type StatsFragment } from "@/lib/stats/categories";
import type { InputKind } from "@/lib/stats/definition";
import type { StatsStore } from "./stats-store";
import {
  type CellProblem, type CellValue, type Entering, type Entries, type Entry, type RowEntries, type StatValues,
  nextRequest, NOTHING_ENTERED, onlyOf, problemsOf, shownOf, tapped, unsent, withEntry,
} from "./entering";

export type SaveAnswer<K extends StatCategoryKey> =
  | { kind: "saved"; rows: readonly StatsFragment<K>[] }
  | { kind: "noAnswer" }
  | { kind: "refused" };

export type SendStats = <K extends StatCategoryKey>(
  category: K,
  requestId: string,
  entries: Entries,
) => Promise<SaveAnswer<K>>;

export interface StatEntry {
  get: (category: StatCategoryKey) => Entering;
  subscribe: (category: StatCategoryKey, listener: () => void) => () => void;
  problems: (category: StatCategoryKey, userId: string) => Readonly<Record<string, CellProblem>>;
  shown: (category: StatCategoryKey, userId: string, field: string) => CellValue;
  enter: (category: StatCategoryKey, userId: string, field: string, value: CellValue) => void;
  tap: (category: StatCategoryKey, userId: string, field: string, by: 1 | -1) => void;
  goOn: (category: StatCategoryKey) => void;
  keepOnly: (userIds: ReadonlySet<string>) => ReadonlySet<string>;
}

const isEmpty = (entries: Entries) => Object.keys(entries).length === 0;

const CATEGORIES = Object.keys(STAT_CATEGORIES) as StatCategoryKey[];

export function createStatEntry(stats: StatsStore, send: SendStats): StatEntry {
  const held = new Map<StatCategoryKey, Entering>();
  const listeners = new Map<StatCategoryKey, Set<() => void>>();
  let mayEnter: ReadonlySet<string> = new Set();

  const get = (category: StatCategoryKey) => held.get(category) ?? NOTHING_ENTERED;

  function put(category: StatCategoryKey, entering: Entering) {
    if (entering === get(category)) return;
    held.set(category, entering);
    listeners.get(category)?.forEach((listener) => listener());
  }

  function serverRow(category: StatCategoryKey, userId: string): StatValues | null {
    return (stats.getRow(category, userId)?.server ?? null) as StatValues | null;
  }

  function problemsIn(category: StatCategoryKey, userId: string, unsaved: RowEntries) {
    const { definition } = STAT_CATEGORIES[category];
    const row = {
      ...serverRow(category, userId),
      ...shownOf(get(category).request?.entries[userId] ?? {}),
    };
    return problemsOf(definition, row, unsaved);
  }

  function goOn(category: StatCategoryKey) {
    const entering = get(category);
    const { request } = entering;
    if (request?.state === "sending") return;
    if (request?.state === "noAnswer") {
      put(category, { ...entering, request: { ...request, state: "sending" } });
    } else {
      if (request) put(category, unsent(entering));
      put(
        category,
        nextRequest(get(category), crypto.randomUUID(), (userId, unsaved) =>
          problemsIn(category, userId, unsaved),
        ),
      );
    }
    void transmit(category);
  }

  async function transmit<K extends StatCategoryKey>(category: K) {
    const { request } = get(category);
    if (!request) return;
    const answer = await send(category, request.id, request.entries);
    if (answer.kind === "saved") {
      stats.saved(
        category,
        answer.rows.filter(({ user }) => user.__typename === "User" && mayEnter.has(user.id)),
      );
      put(category, { ...get(category), request: null });
      return goOn(category);
    }
    const entering = get(category);
    const entries = entering.request?.entries ?? {};
    const isOver = isEmpty(entries);
    put(category, {
      ...entering,
      request: isOver ? null : { id: request.id, entries, state: answer.kind },
    });
    if (isOver) goOn(category);
  }

  function shown(category: StatCategoryKey, userId: string, field: string): CellValue {
    const { unsaved, request } = get(category);
    const entry = unsaved[userId]?.[field] ?? request?.entries[userId]?.[field];
    return entry ? entry.shown : (serverRow(category, userId)?.[field] ?? null);
  }

  function add(category: StatCategoryKey, userId: string, field: string, entry: Entry) {
    const entering = get(category);
    put(category, { ...entering, unsaved: withEntry(entering.unsaved, userId, field, entry) });
    goOn(category);
  }

  for (const category of CATEGORIES) {
    stats.subscribeCategory(category, () => {
      if (!get(category).request) goOn(category);
    });
  }

  return {
    get,
    subscribe(category, listener) {
      const others = listeners.get(category) ?? new Set();
      listeners.set(category, others.add(listener));
      return () => others.delete(listener);
    },
    problems: (category, userId) =>
      problemsIn(category, userId, get(category).unsaved[userId] ?? {}),
    shown,
    enter: (category, userId, field, value) =>
      add(category, userId, field, { shown: value, send: { set: value } }),
    tap(category, userId, field, by) {
      const { inputs } = STAT_CATEGORIES[category].definition;
      const kind = (inputs as Readonly<Partial<Record<string, InputKind>>>)[field];
      const entry = kind && tapped(shown(category, userId, field), by, kind);
      if (entry) add(category, userId, field, entry);
    },
    goOn,
    keepOnly(userIds) {
      mayEnter = userIds;
      const lost = CATEGORIES.flatMap((category) => {
        const { unsaved, request } = get(category);
        const entries = onlyOf(request?.entries ?? {}, userIds);
        const isOver = request !== null && request.state !== "sending" && isEmpty(entries);
        const waiting = request?.state === "noAnswer" ? Object.keys(request.entries) : [];
        put(category, {
          unsaved: onlyOf(unsaved, userIds),
          request: request && !isOver ? { ...request, entries } : null,
        });
        if (isOver) goOn(category);
        return request?.state === "refused" ? [] : [...Object.keys(unsaved), ...waiting];
      });
      return new Set(lost.filter((userId) => !userIds.has(userId)));
    },
  };
}

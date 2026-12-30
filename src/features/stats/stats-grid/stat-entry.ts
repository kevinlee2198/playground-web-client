import { STAT_CATEGORIES, type StatCategoryKey, type StatsFragment } from "@/features/stats/categories";
import { createListeners } from "./listeners";
import type { StatsStore } from "./stats-store";
import {
  type CellProblem, type CellValue, type Entering, type Entries, type Entry, type RowEntries, type RowRules, type SaveRequest, type StatValues,
  nextRequest, NOTHING_ENTERED, onlyOf, possibleOf, problemsOf, shownOf, tapped, unsent, withEntry,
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
  problems: (category: StatCategoryKey, athleteId: string) => Readonly<Record<string, CellProblem>>;
  shown: (category: StatCategoryKey, athleteId: string, field: string) => CellValue;
  enter: (category: StatCategoryKey, athleteId: string, field: string, value: CellValue) => void;
  tap: (category: StatCategoryKey, athleteId: string, field: string, by: 1 | -1) => void;
  goOn: (category: StatCategoryKey) => void;
  keepOnly: (athleteIds: ReadonlySet<string>) => ReadonlySet<string>;
}

const isEmpty = (entries: Entries) => Object.keys(entries).length === 0;

const CATEGORIES = Object.keys(STAT_CATEGORIES) as StatCategoryKey[];

export function createStatEntry(stats: StatsStore, send: SendStats): StatEntry {
  const held = new Map<StatCategoryKey, Entering>();
  const { subscribe, tell } = createListeners();
  let mayEnter: ReadonlySet<string> = new Set();

  const get = (category: StatCategoryKey) => held.get(category) ?? NOTHING_ENTERED;

  function put(category: StatCategoryKey, entering: Entering) {
    if (entering === get(category)) return;
    held.set(category, entering);
    tell(category);
  }

  function serverRow(category: StatCategoryKey, athleteId: string): StatValues | null {
    return (stats.getRow(category, athleteId)?.server ?? null) as StatValues | null;
  }

  function rowUnder(category: StatCategoryKey, athleteId: string, request: SaveRequest | null) {
    return { ...serverRow(category, athleteId), ...shownOf(request?.entries[athleteId] ?? {}) };
  }

  function problemsIn(category: StatCategoryKey, athleteId: string, unsaved: RowEntries) {
    const { definition } = STAT_CATEGORIES[category];
    return problemsOf(definition, rowUnder(category, athleteId, get(category).request), unsaved);
  }

  function possible(category: StatCategoryKey, { unsaved, request }: Entering): Entering {
    const { inputs }: RowRules = STAT_CATEGORIES[category].definition;
    const settled =
      request?.state === "refused"
        ? {
            ...request,
            entries: possibleOf(request.entries, (athleteId) => serverRow(category, athleteId), inputs),
          }
        : request;
    return {
      unsaved: possibleOf(unsaved, (athleteId) => rowUnder(category, athleteId, settled), inputs),
      request: settled,
    };
  }

  function putPossible(category: StatCategoryKey, entering: Entering) {
    const { unsaved, request } = possible(category, entering);
    const isOver = request !== null && request.state !== "sending" && isEmpty(request.entries);
    put(category, { unsaved, request: isOver ? null : request });
    if (isOver) goOn(category);
  }

  function goOn(category: StatCategoryKey) {
    const entering = get(category);
    const { request } = entering;
    if (request?.state === "sending") return;
    if (request?.state === "noAnswer") {
      put(category, { ...entering, request: { ...request, state: "sending" } });
    } else {
      put(category, possible(category, request ? unsent(entering) : entering));
      put(
        category,
        nextRequest(get(category), crypto.randomUUID(), (athleteId, unsaved) =>
          problemsIn(category, athleteId, unsaved),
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
        answer.rows.filter(({ athlete }) => mayEnter.has(athlete.id)),
      );
      put(category, { ...get(category), request: null });
      return goOn(category);
    }
    const entering = get(category);
    const entries = entering.request?.entries ?? {};
    putPossible(category, {
      ...entering,
      request: { id: request.id, entries, state: answer.kind },
    });
  }

  function shown(category: StatCategoryKey, athleteId: string, field: string): CellValue {
    const { unsaved, request } = get(category);
    const entry = unsaved[athleteId]?.[field] ?? request?.entries[athleteId]?.[field];
    return entry ? entry.shown : (serverRow(category, athleteId)?.[field] ?? null);
  }

  function add(category: StatCategoryKey, athleteId: string, field: string, entry: Entry) {
    const entering = get(category);
    put(category, { ...entering, unsaved: withEntry(entering.unsaved, athleteId, field, entry) });
    goOn(category);
  }

  for (const category of CATEGORIES) {
    stats.subscribeCategory(category, () => {
      const entering = get(category);
      if (entering.request) putPossible(category, entering);
      else goOn(category);
    });
  }

  return {
    get,
    subscribe,
    problems: (category, athleteId) =>
      problemsIn(category, athleteId, get(category).unsaved[athleteId] ?? {}),
    shown,
    enter: (category, athleteId, field, value) =>
      add(category, athleteId, field, { shown: value, send: { set: value } }),
    tap(category, athleteId, field, by) {
      const { inputs }: RowRules = STAT_CATEGORIES[category].definition;
      const kind = inputs[field];
      const entry = kind && tapped(shown(category, athleteId, field), by, kind);
      if (entry) add(category, athleteId, field, entry);
    },
    goOn,
    keepOnly(athleteIds) {
      mayEnter = athleteIds;
      const lost = CATEGORIES.flatMap((category) => {
        const { unsaved, request } = get(category);
        const waiting = request?.state === "noAnswer" ? Object.keys(request.entries) : [];
        putPossible(category, {
          unsaved: onlyOf(unsaved, athleteIds),
          request: request && { ...request, entries: onlyOf(request.entries, athleteIds) },
        });
        return request?.state === "refused" ? [] : [...Object.keys(unsaved), ...waiting];
      });
      return new Set(lost.filter((athleteId) => !athleteIds.has(athleteId)));
    },
  };
}

import type {
  GameStatsSnapshot,
  StatCategoryKey,
  StatsFragment,
  StatsRows,
} from "@/features/stats/categories";
import { isUserStatsRow } from "@/features/stats/base";
import { createListeners } from "./listeners";

export interface RowView<K extends StatCategoryKey> {
  server: StatsRows<K>[number] | null;
}

export interface StatsStore {
  getRow: <K extends StatCategoryKey>(category: K, userId: string) => RowView<K> | undefined;
  getServerRows: <K extends StatCategoryKey>(category: K) => StatsRows<K>;
  isReadFailed: (category: StatCategoryKey) => boolean;
  subscribeRow: (category: StatCategoryKey, userId: string, listener: () => void) => () => void;
  subscribeCategory: (category: StatCategoryKey, listener: () => void) => () => void;
  saved: <K extends StatCategoryKey>(category: K, rows: readonly StatsFragment<K>[]) => void;
  swap: (stats: GameStatsSnapshot) => void;
  fill: (stats: GameStatsSnapshot) => void;
}

type RowViews<K extends StatCategoryKey> = ReadonlyMap<string, RowView<K>>;

function rowKey(category: StatCategoryKey, id: string): string {
  return `${category} ${id}`;
}

export function createStatsStore(initial: GameStatsSnapshot | null): StatsStore {
  const views: { [K in StatCategoryKey]?: RowViews<K> } = {};
  const { subscribe, tell } = createListeners();
  const removed = new Set<string>();

  function viewsOf<K extends StatCategoryKey>(category: K): RowViews<K> | undefined {
    return views[category];
  }

  function putRows<K extends StatCategoryKey>(
    category: K,
    rows: readonly StatsFragment<K>[],
    others?: RowViews<K>,
  ) {
    const held = viewsOf(category);
    const next = new Map(others);
    for (const row of rows.filter(isUserStatsRow)) {
      const known = held?.get(row.user.id);
      const isKnown = known?.server?.id === row.id && row.version <= known.server.version;
      next.set(row.user.id, isKnown ? known : { server: row });
    }
    (views as Record<K, RowViews<K>>)[category] = next;

    for (const [userId, { server }] of held ?? []) {
      if (server && !next.has(userId)) removed.add(rowKey(category, server.id));
    }
    const userIds = new Set([...(held?.keys() ?? []), ...next.keys()]);
    const changed = [...userIds].filter((userId) => held?.get(userId) !== next.get(userId));
    for (const userId of changed) tell(rowKey(category, userId));
    if (!held || changed.length > 0) tell(category);
  }

  function isReadFailed(category: StatCategoryKey) {
    return views[category] === undefined;
  }

  function swapWhere(stats: GameStatsSnapshot, isWanted: (category: StatCategoryKey) => boolean) {
    for (const category of Object.keys(stats) as StatCategoryKey[]) {
      const rows = stats[category];
      if (rows && isWanted(category)) putRows(category, rows);
    }
  }

  function takeNewer<K extends StatCategoryKey>(stats: GameStatsSnapshot, category: K) {
    const held = viewsOf(category);
    const rows: readonly StatsFragment<K>[] = stats[category] ?? [];
    const newer = rows.filter((row) => {
      if (!isUserStatsRow(row)) return false;
      const known = held?.get(row.user.id)?.server;
      if (!known) return !removed.has(rowKey(category, row.id));
      return known.id === row.id && row.version > known.version;
    });
    if (newer.length > 0) putRows(category, newer, held);
  }

  const store: StatsStore = {
    getRow: (category, userId) => viewsOf(category)?.get(userId),
    getServerRows: (category) =>
      [...(viewsOf(category)?.values() ?? [])].flatMap(({ server }) => server ?? []),
    isReadFailed,
    subscribeRow: (category, userId, listener) => subscribe(rowKey(category, userId), listener),
    subscribeCategory: subscribe,
    saved: (category, rows) => putRows(category, rows, viewsOf(category)),
    swap: (stats) => swapWhere(stats, () => true),
    fill(stats) {
      swapWhere(stats, isReadFailed);
      for (const category of Object.keys(stats) as StatCategoryKey[]) takeNewer(stats, category);
    },
  };
  if (initial) store.fill(initial);
  return store;
}

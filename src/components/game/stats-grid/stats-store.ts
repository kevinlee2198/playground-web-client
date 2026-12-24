import type { GameStatsSnapshot, StatCategoryKey, StatsRows } from "@/lib/stats/categories";

type StatsRow<K extends StatCategoryKey> = StatsRows<K>[number];

export interface RowView<K extends StatCategoryKey> {
  server: StatsRow<K> | null;
}

export interface StatsStoreSnapshot {
  revision: number;
  rosterUserIds: ReadonlySet<string> | null;
  stats: GameStatsSnapshot;
}

interface SnapshotOutcome {
  isApplied: boolean;
  hasNewPlayers: boolean;
}

export interface StatsStore {
  getRow: <K extends StatCategoryKey>(category: K, userId: string) => RowView<K> | undefined;
  getServerRows: <K extends StatCategoryKey>(category: K) => StatsRows<K>;
  isReadFailed: (category: StatCategoryKey) => boolean;
  subscribeRow: (category: StatCategoryKey, userId: string, listener: () => void) => () => void;
  subscribeCategory: (category: StatCategoryKey, listener: () => void) => () => void;
  applySaved: <K extends StatCategoryKey>(category: K, event: { rows: StatsRows<K> }) => void;
  applySnapshot: (snapshot: StatsStoreSnapshot) => SnapshotOutcome;
  startCatchUp: () => (snapshot: StatsStoreSnapshot) => SnapshotOutcome;
}

type RowViews = {
  [K in StatCategoryKey]?: Map<string, RowView<K>>;
};

type RowIds = ReadonlyMap<StatCategoryKey, ReadonlySet<string>>;

function rowKey(category: StatCategoryKey, userId: string): string {
  return `${category} ${userId}`;
}

function supersedes<K extends StatCategoryKey>(row: StatsRow<K>, current: StatsRow<K>): boolean {
  return row.id === current.id
    ? row.version > current.version
    : BigInt(row.id) > BigInt(current.id);
}

export function createStatsStore(initial: StatsStoreSnapshot): StatsStore {
  const views: RowViews = {};
  const reads = new Map<StatCategoryKey, "loaded" | "failed">();
  const listeners = new Map<string, Set<() => void>>();
  let revision = initial.revision;
  let roster: ReadonlySet<string> = new Set();

  function subscribe(key: string, listener: () => void) {
    const others = listeners.get(key) ?? new Set();
    listeners.set(key, others.add(listener));
    return () => {
      others.delete(listener);
      if (others.size === 0 && listeners.get(key) === others) listeners.delete(key);
    };
  }

  function notify(key: string) {
    for (const listener of listeners.get(key) ?? []) listener();
  }

  function viewsOf<K extends StatCategoryKey>(category: K): Map<string, RowView<K>> {
    return (views[category] ??= new Map() as RowViews[K])!;
  }

  function merge<K extends StatCategoryKey>(category: K, rows: StatsRows<K>) {
    const current = viewsOf(category);
    const changedUserIds: string[] = [];
    for (const row of rows) {
      const known = current.get(row.user.id)?.server;
      if (known && !supersedes<K>(row, known)) continue;
      current.set(row.user.id, { server: row });
      changedUserIds.push(row.user.id);
    }
    for (const userId of changedUserIds) notify(rowKey(category, userId));
    return changedUserIds.length > 0;
  }

  function drop(category: StatCategoryKey, userIds: string[]) {
    const dropped = userIds.filter((userId) => views[category]?.delete(userId));
    for (const userId of dropped) notify(rowKey(category, userId));
    return dropped.length > 0;
  }

  function dropDeleted<K extends StatCategoryKey>(
    category: K,
    rows: StatsRows<K>,
    rowIdsAtStart: RowIds,
  ) {
    const userIdsInRead = new Set(rows.map(({ user }) => user.id));
    const deletedUserIds = store
      .getServerRows(category)
      .filter(({ id, user }) => rowIdsAtStart.get(category)?.has(id) && !userIdsInRead.has(user.id))
      .map(({ user }) => user.id);
    return drop(category, deletedUserIds);
  }

  function onRosterChanged(userIdsOnRoster: ReadonlySet<string>) {
    const removed = [...roster].filter((userId) => !userIdsOnRoster.has(userId));
    roster = userIdsOnRoster;
    for (const category of Object.keys(views) as StatCategoryKey[]) {
      if (drop(category, removed)) notify(category);
    }
  }

  function applyRead<K extends StatCategoryKey>(
    category: K,
    rows: StatsRows<K> | null,
    rowIdsAtStart: RowIds,
  ) {
    const before = reads.get(category);
    if (rows !== null) reads.set(category, "loaded");
    else if (before !== "loaded") reads.set(category, "failed");
    const hasDropped = rows !== null && dropDeleted(category, rows, rowIdsAtStart);
    const hasNewRows = merge(category, rows?.filter(({ user }) => roster.has(user.id)) ?? []);
    if (hasDropped || hasNewRows || reads.get(category) !== before) notify(category);
  }

  function heldRowIds(): RowIds {
    const categories = Object.keys(views) as StatCategoryKey[];
    return new Map(
      categories.map((category) => [
        category,
        new Set(store.getServerRows(category).map(({ id }) => id)),
      ]),
    );
  }

  function apply(
    { revision: newRevision, rosterUserIds: newRoster, stats }: StatsStoreSnapshot,
    rowIdsAtStart: RowIds,
  ): SnapshotOutcome {
    if (newRevision < revision) return { isApplied: false, hasNewPlayers: false };
    revision = newRevision;
    const rosterUserIds = newRoster ?? roster;
    const hasNewPlayers = [...rosterUserIds].some((userId) => !roster.has(userId));
    onRosterChanged(rosterUserIds);
    for (const category of Object.keys(stats) as StatCategoryKey[]) {
      const rows = stats[category];
      if (rows !== undefined) applyRead(category, rows, rowIdsAtStart);
    }
    return { isApplied: true, hasNewPlayers };
  }

  const store: StatsStore = {
    getRow: (category, userId) => viewsOf(category).get(userId),
    getServerRows: (category) =>
      [...viewsOf(category).values()].flatMap(({ server }) => server ?? []),
    isReadFailed: (category) => reads.get(category) === "failed",
    subscribeRow: (category, userId, listener) => subscribe(rowKey(category, userId), listener),
    subscribeCategory: subscribe,
    applySaved(category, { rows }) {
      if (merge(category, rows)) notify(category);
    },
    applySnapshot: (snapshot) => apply(snapshot, new Map()),
    startCatchUp() {
      const rowIdsAtStart = heldRowIds();
      return (snapshot) => apply(snapshot, rowIdsAtStart);
    },
  };
  store.applySnapshot(initial);
  return store;
}

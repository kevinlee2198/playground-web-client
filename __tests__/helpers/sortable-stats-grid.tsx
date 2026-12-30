import {
  createStatEntry,
  type SendStats,
  type StatEntry,
} from "@/features/stats/stats-grid/stat-entry";
import { StatsGrid } from "@/features/stats/stats-grid/stats-grid";
import { createStatsStore, type StatsStore } from "@/features/stats/stats-grid/stats-store";
import { StatEntryProvider } from "@/features/stats/stats-grid/use-stat-entry";
import { StatsStoreProvider } from "@/features/stats/stats-grid/use-stats-store";
import {
  type GameStatsSnapshot,
  STAT_CATEGORIES,
  type StatCategoryKey,
} from "@/features/stats/categories";
import type { StatsDefinition } from "@/features/stats/definition";
import { initialSort, toggleSort } from "@/features/stats/sort";
import type { GridPlayer, StatsNode } from "@/features/stats/stats-grid/rows";
import { mockUserRef } from "../../tests/fixtures/mock-data/games";
import { type ComponentProps, type ReactNode, useMemo, useState } from "react";

export function gridPlayer(id: string, name: string): GridPlayer {
  return {
    id,
    person: { name, user: mockUserRef(`user-${id}`, name) },
    name,
    distinctName: name,
  };
}

const NO_ROWS = Object.fromEntries(Object.keys(STAT_CATEGORIES).map((category) => [category, []]));

export function storeOf(stats: GameStatsSnapshot): StatsStore {
  return createStatsStore({ ...NO_ROWS, ...stats });
}

const neverAnswered: SendStats = () => new Promise(() => {});

export function statEntryOf(
  store: StatsStore,
  players: readonly GridPlayer[],
  send: SendStats = neverAnswered,
): StatEntry {
  const statEntry = createStatEntry(store, send);
  statEntry.keepOnly(new Set(players.map(({ id }) => id)));
  return statEntry;
}

interface StatsProvidersProps {
  store: StatsStore;
  statEntry?: StatEntry;
  children: ReactNode;
}

export function StatsProviders({ store, statEntry, children }: StatsProvidersProps) {
  const nothingEntered = useMemo(() => statEntryOf(store, []), [store]);
  return (
    <StatsStoreProvider value={store}>
      <StatEntryProvider value={statEntry ?? nothingEntered}>{children}</StatEntryProvider>
    </StatsStoreProvider>
  );
}

type StatsGridProps<K extends StatCategoryKey> = Omit<
  ComponentProps<typeof StatsGrid<K>>,
  "sort" | "onSort"
>;

export function SortableGrid<K extends StatCategoryKey>(props: StatsGridProps<K>) {
  const [sort, setSort] = useState(() => initialSort(STAT_CATEGORIES[props.category].definition));
  return (
    <StatsGrid
      {...props}
      sort={sort}
      onSort={(key) => setSort((previous) => toggleSort(previous, key))}
    />
  );
}

export type SortableStatsGridProps<T extends StatsNode> = Omit<
  StatsGridProps<StatCategoryKey>,
  "category"
> & { definition: StatsDefinition<T>; stats: readonly T[] };

export function SortableStatsGrid<T extends StatsNode>({
  definition: { category },
  stats,
  ...props
}: SortableStatsGridProps<T>) {
  const store = useMemo(() => storeOf({ [category]: stats }), [category, stats]);
  return (
    <StatsProviders store={store}>
      <SortableGrid {...props} category={category} />
    </StatsProviders>
  );
}

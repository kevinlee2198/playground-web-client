import {
  createStatEntry,
  type SendStats,
  type StatEntry,
} from "@/components/game/stats-grid/stat-entry";
import { StatsGrid } from "@/components/game/stats-grid/stats-grid";
import { createStatsStore, type StatsStore } from "@/components/game/stats-grid/stats-store";
import { StatEntryProvider } from "@/components/game/stats-grid/use-stat-entry";
import { StatsStoreProvider } from "@/components/game/stats-grid/use-stats-store";
import {
  type GameStatsSnapshot,
  STAT_CATEGORIES,
  type StatCategoryKey,
} from "@/lib/stats/categories";
import type { StatsDefinition } from "@/lib/stats/definition";
import { initialSort, toggleSort } from "@/lib/stats/sort";
import type { StatsNode, UserStatsRow } from "@/lib/types/stats/base";
import type { UserRef } from "@/lib/types/game";
import { type ComponentProps, type ReactNode, useMemo, useState } from "react";

const NO_ROWS = Object.fromEntries(Object.keys(STAT_CATEGORIES).map((category) => [category, []]));

export function storeOf(stats: GameStatsSnapshot): StatsStore {
  return createStatsStore({ ...NO_ROWS, ...stats });
}

const neverAnswered: SendStats = () => new Promise(() => {});

export function statEntryOf(
  store: StatsStore,
  players: readonly UserRef[],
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
> & { definition: StatsDefinition<T>; stats: readonly UserStatsRow<T>[] };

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

import { StatsGrid } from "@/components/game/stats-grid/stats-grid";
import { createStatsStore, type StatsStore } from "@/components/game/stats-grid/stats-store";
import { StatsStoreProvider } from "@/components/game/stats-grid/use-stats-store";
import {
  type GameStatsSnapshot,
  STAT_CATEGORIES,
  type StatCategoryKey,
} from "@/lib/stats/categories";
import type { StatsDefinition } from "@/lib/stats/definition";
import { initialSort, toggleSort } from "@/lib/stats/sort";
import type { UserRef } from "@/lib/types/game";
import type { StatsNode, UserStatsRow } from "@/lib/types/stats/base";
import { type ComponentProps, useMemo, useState } from "react";

export function storeOf(stats: GameStatsSnapshot): StatsStore {
  const rows = Object.values(stats) as ({ user: UserRef }[] | null)[];
  return createStatsStore({
    revision: 0,
    rosterUserIds: new Set(rows.flatMap((each) => each?.map(({ user }) => user.id) ?? [])),
    stats,
  });
}

type StatsGridProps<K extends StatCategoryKey> = Omit<
  ComponentProps<typeof StatsGrid<K>>,
  "sort" | "onSort"
>;

function SortableGrid<K extends StatCategoryKey>(props: StatsGridProps<K>) {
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
    <StatsStoreProvider value={store}>
      <SortableGrid {...props} category={category} />
    </StatsStoreProvider>
  );
}

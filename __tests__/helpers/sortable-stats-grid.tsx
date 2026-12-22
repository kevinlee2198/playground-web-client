import { StatsGrid } from "@/components/game/stats-grid/stats-grid";
import { initialSort, toggleSort } from "@/lib/stats/sort";
import type { StatsNode } from "@/lib/types/stats/base";
import { type ComponentProps, useState } from "react";

export type SortableStatsGridProps<T extends StatsNode> = Omit<
  ComponentProps<typeof StatsGrid<T>>,
  "sort" | "onSort"
>;

export function SortableStatsGrid<T extends StatsNode>(props: SortableStatsGridProps<T>) {
  const [sort, setSort] = useState(() => initialSort(props.definition));
  return (
    <StatsGrid
      {...props}
      sort={sort}
      onSort={(key) => setSort((previous) => toggleSort(previous, key))}
    />
  );
}

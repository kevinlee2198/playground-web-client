"use client";

import {
  categoriesOf,
  STAT_CATEGORIES,
  type StatCategoryKey,
  type StatsFragment,
  type StatsRows,
} from "@/features/stats/categories";
import type { NumberStatKey } from "@/features/stats/definition";
import type { StatSort } from "@/features/stats/sort";
import type { SportType } from "@/graphql/enums.generated";
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import {
  bestStats,
  type GridPlayer,
  type GridRow,
  gridRows,
  hasRecordedValue,
  orderRows,
  type StatsViewer,
} from "./rows";
import type { RowView, StatsStore } from "./stats-store";

const StatsStoreContext = createContext<StatsStore | null>(null);

export const StatsStoreProvider = StatsStoreContext.Provider;

export function useStatsStore(): StatsStore {
  const store = useContext(StatsStoreContext);
  if (!store) throw new Error("There is no StatsStoreProvider around this component");
  return store;
}

export function useStatsRow<K extends StatCategoryKey>(
  category: K,
  athleteId: string,
): RowView<K> | undefined {
  const store = useStatsStore();
  const subscribe = useCallback(
    (listener: () => void) => store.subscribeRow(category, athleteId, listener),
    [store, category, athleteId],
  );
  const read = () => store.getRow(category, athleteId);
  return useSyncExternalStore(subscribe, read, read);
}

export function useDerivedFrom<T>(
  subscribe: (listener: () => void) => () => void,
  derive: () => T,
): T {
  const read = () => JSON.stringify(derive());
  const derived = useSyncExternalStore(subscribe, read, read);
  return useMemo(() => JSON.parse(derived) as T, [derived]);
}

function useDerived<T>(
  categories: readonly StatCategoryKey[],
  derive: (store: StatsStore) => T,
): T {
  const store = useStatsStore();
  const subscribe = useCallback(
    (listener: () => void) => {
      const stops = categories.map((category) => store.subscribeCategory(category, listener));
      return () => stops.forEach((stop) => stop());
    },
    [store, categories],
  );
  return useDerivedFrom(subscribe, () => derive(store));
}

export function useFailedCategories(categories: readonly StatCategoryKey[]): StatCategoryKey[] {
  return useDerived(categories, (store) => categories.filter(store.isReadFailed));
}

export function useRecordedCategories(
  categories: readonly StatCategoryKey[],
  isRecorded: <K extends StatCategoryKey>(category: K, rows: StatsRows<K>) => boolean,
): StatCategoryKey[] {
  return useDerived(categories, (store) =>
    categories.filter((category) => isRecorded(category, store.getServerRows(category))),
  );
}

function athletesWithNumbers<K extends StatCategoryKey>(store: StatsStore, category: K): string[] {
  const { definition } = STAT_CATEGORIES[category];
  return store
    .getServerRows(category)
    .flatMap((row) => (hasRecordedValue(definition, row) ? row.athlete.id : []));
}

export type HasNumbers = (athletes: readonly { id: string }[]) => boolean;

export function useHasNumbers(sportType: SportType): HasNumbers {
  const categories = categoriesOf(sportType);
  const isUnknown = useFailedCategories(categories).length > 0;
  const withNumbers = useDerived(categories, (store) =>
    categories.flatMap((category) => athletesWithNumbers(store, category)),
  );
  return (athletes) => athletes.some(({ id }) => isUnknown || withNumbers.includes(id));
}

interface GridRowsOptions {
  players: readonly GridPlayer[];
  viewer: StatsViewer;
}

function useDerivedFromGridRows<K extends StatCategoryKey, T>(
  category: K,
  { players, viewer }: GridRowsOptions,
  derive: (rows: GridRow<StatsFragment<K>>[]) => T,
): T {
  const { definition } = STAT_CATEGORIES[category];
  const categories = useMemo(() => [category], [category]);
  return useDerived(categories, (store) =>
    derive(gridRows({ definition, players, viewer, stats: store.getServerRows(category) })),
  );
}

export function useCategoryRowIds<K extends StatCategoryKey>(
  category: K,
  sort: StatSort<StatsFragment<K>> | null,
  options: GridRowsOptions,
): string[] {
  return useDerivedFromGridRows(category, options, (rows) =>
    orderRows(rows, sort).map(({ player }) => player.id),
  );
}

export function useSteadyOrder(
  liveIds: readonly string[],
  sort: object | null,
  isSteady: boolean,
): readonly string[] {
  const [kept, setKept] = useState<{ ids: readonly string[]; sort: object | null } | null>(null);
  if (!isSteady) {
    if (kept) setKept(null);
    return liveIds;
  }

  const shown = kept?.sort === sort ? kept.ids : [];
  const ids = [
    ...shown.filter((id) => liveIds.includes(id)),
    ...liveIds.filter((id) => !shown.includes(id)),
  ];
  if (shown.join(" ") === ids.join(" ")) return shown;
  setKept({ ids, sort });
  return ids;
}

export function useBestStats<K extends StatCategoryKey>(
  category: K,
  keys: readonly NumberStatKey<StatsFragment<K>>[],
  options: GridRowsOptions,
): Record<string, string> {
  return useDerivedFromGridRows(category, options, (rows) => bestStats(rows, keys));
}

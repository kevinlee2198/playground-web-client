import {
  flagStat,
  numberStat,
  type NumberStatKey,
  type StatColumn,
  type StatsDefinition,
} from "@/features/stats/definition";
import { sortByNumber, type StatSort } from "@/features/stats/sort";
import type { UserRef } from "@/lib/types/game";
import type { StatsNode, UserStatsRow } from "@/features/stats/base";

export interface StatsViewer {
  userId: string | null;
  enterStats: boolean;
  enterOwnStats: boolean;
}

export interface GridRow<T> {
  player: UserRef;
  stats: T | null;
  hasValues: boolean;
  isYou: boolean;
}

export function canEditRow(
  { userId, enterStats, enterOwnStats }: StatsViewer,
  playerId: string,
): boolean {
  return enterStats || (enterOwnStats && playerId === userId);
}

export function isOwnRow(viewer: StatsViewer, playerId: string): boolean {
  return !viewer.enterStats && canEditRow(viewer, playerId);
}

export function hasRecordedValue<T>(
  { columns }: Pick<StatsDefinition<T>, "columns">,
  stats: T,
): boolean {
  return (columns as readonly StatColumn<T>[]).some((column) => {
    switch (column.kind) {
      case "field":
        return numberStat(stats, column.key) !== null;
      case "flag":
        return flagStat(stats, column.key) !== null;
      case "madeAttempted":
        return (
          numberStat(stats, column.made) !== null || numberStat(stats, column.attempted) !== null
        );
      case "computed":
        return false;
    }
  });
}

interface GridRowsInput<T extends StatsNode> {
  definition: StatsDefinition<T>;
  players: readonly UserRef[];
  stats: readonly UserStatsRow<T>[];
  viewer: StatsViewer;
}

export function gridRows<T extends StatsNode>({
  definition,
  players,
  stats,
  viewer,
}: GridRowsInput<T>): GridRow<T>[] {
  const statsByPlayer = new Map(stats.map((row) => [row.user.id, row]));
  return players.flatMap((player) => {
    const row = statsByPlayer.get(player.id) ?? null;
    const hasValues = row !== null && hasRecordedValue<T>(definition, row);
    return hasValues || canEditRow(viewer, player.id)
      ? [
          {
            player,
            stats: row,
            hasValues,
            isYou: isOwnRow(viewer, player.id),
          },
        ]
      : [];
  });
}

export function orderRows<T>(rows: readonly GridRow<T>[], sort: StatSort<T> | null): GridRow<T>[] {
  const others = rows.filter((row) => !row.isYou);
  const recorded = others.filter((row) => row.hasValues);
  return [
    ...rows.filter((row) => row.isYou),
    ...(sort === null
      ? recorded
      : sortByNumber(
          recorded,
          ({ stats }) => (stats === null ? null : numberStat(stats, sort.key)),
          sort.direction,
        )),
    ...others.filter((row) => !row.hasValues),
  ];
}

export function columnMaxima<T>(
  rows: readonly GridRow<T>[],
  keys: readonly NumberStatKey<T>[],
): ReadonlyMap<string, number> {
  const maxima = new Map<string, number>();
  for (const key of keys) {
    const values = rows.flatMap(({ stats }) =>
      stats === null ? [] : (numberStat(stats, key) ?? []),
    );
    const max = Math.max(...values);
    if (values.some((value) => value < max)) maxima.set(key, max);
  }
  return maxima;
}

export function bestStats<T>(
  rows: readonly GridRow<T>[],
  keys: readonly NumberStatKey<T>[],
): Record<string, string> {
  const maxima = columnMaxima(rows, keys);
  return Object.fromEntries(
    rows.flatMap(({ player, stats }) => {
      const best = keys.filter(
        (key) => stats !== null && maxima.has(key) && numberStat(stats, key) === maxima.get(key),
      );
      return best.length > 0 ? [[player.id, best.join(" ")]] : [];
    }),
  );
}

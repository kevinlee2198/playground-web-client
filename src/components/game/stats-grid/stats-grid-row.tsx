"use client";

import type { StatCategoryKey, StatsFragment } from "@/lib/stats/categories";
import type { UserRef } from "@/lib/types/game";
import { useFormatter, useTranslations } from "next-intl";
import { memo } from "react";
import type { ActiveCellStore } from "./active-cell";
import { type GridTarget, isEditableTarget, targetText } from "./grid-layout";
import type { GridTooltipHandle } from "./grid-tooltip";
import { StatsGridCell, StatsGridPlayerCell } from "./stats-grid-cell";
import { useStatsRow } from "./use-stats-store";

export type NamedTarget<T> = GridTarget<T> & { name: string };

interface StatsGridRowProps<K extends StatCategoryKey> {
  category: K;
  player: UserRef;
  isYou: boolean;
  canEdit: boolean;
  targets: readonly NamedTarget<StatsFragment<K>>[];
  best: string;
  activeCell: ActiveCellStore;
  tooltip: GridTooltipHandle;
}

function Row<K extends StatCategoryKey>({
  category,
  player,
  isYou,
  canEdit,
  targets,
  best,
  activeCell,
  tooltip,
}: StatsGridRowProps<K>) {
  const stats: StatsFragment<K> | null = useStatsRow(category, player.id)?.server ?? null;
  const bestTargets = best.split(" ");
  const t = useTranslations();
  const format = useFormatter();

  function spoken(target: NamedTarget<StatsFragment<K>>, text: string): string {
    if (text === "") return t("game.stats.grid.noValue");
    return target.kind === "flag" ? t("common.labels.yes") : text;
  }

  return (
    <tr className="group/row">
      <StatsGridPlayerCell
        activeCell={activeCell}
        tooltip={tooltip}
        player={player}
        isYou={isYou}
      />
      {targets.map((target) => {
        const text = targetText(target, stats, format);
        return (
          <StatsGridCell
            key={target.id}
            activeCell={activeCell}
            rowKey={player.id}
            targetId={target.id}
            kind={target.kind}
            text={text}
            label={t("game.stats.grid.cell", {
              player: player.displayName,
              stat: target.name,
              value: spoken(target, text),
            })}
            best={bestTargets.includes(target.id)}
            writable={isEditableTarget({ canEdit }, target)}
          />
        );
      })}
    </tr>
  );
}

export const StatsGridRow = memo(Row) as typeof Row;

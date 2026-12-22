"use client";

import type { UserRef } from "@/lib/types/game";
import { useFormatter, useTranslations } from "next-intl";
import { memo } from "react";
import type { ActiveCellStore } from "./active-cell";
import { type GridTarget, isEditableTarget, targetText } from "./grid-layout";
import type { GridTooltipHandle } from "./grid-tooltip";
import { StatsGridCell, StatsGridPlayerCell } from "./stats-grid-cell";

export type NamedTarget<T> = GridTarget<T> & { name: string };

interface StatsGridRowProps<T> {
  player: UserRef;
  stats: T | null;
  isYou: boolean;
  canEdit: boolean;
  targets: readonly NamedTarget<T>[];
  maxima: ReadonlyMap<string, number>;
  activeCell: ActiveCellStore;
  tooltip: GridTooltipHandle;
}

function Row<T>({
  player,
  stats,
  isYou,
  canEdit,
  targets,
  maxima,
  activeCell,
  tooltip,
}: StatsGridRowProps<T>) {
  const t = useTranslations();
  const format = useFormatter();

  function spoken(target: NamedTarget<T>, text: string): string {
    if (text === "") return t("game.stats.grid.noValue");
    return target.kind === "flag" ? t("common.yes") : text;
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
        const max = maxima.get(target.id);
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
            best={
              max !== undefined &&
              stats !== null &&
              target.kind === "number" &&
              target.valueOf(stats) === max
            }
            writable={isEditableTarget({ canEdit }, target)}
          />
        );
      })}
    </tr>
  );
}

export const StatsGridRow = memo(Row) as typeof Row;

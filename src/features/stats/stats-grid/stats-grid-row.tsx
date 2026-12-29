"use client";

import {
  STAT_CATEGORIES,
  type StatCategoryKey,
  type StatsFragment,
} from "@/features/stats/categories";
import type { UserRef } from "@/lib/types/game";
import { useFormatter, useTranslations } from "next-intl";
import { memo } from "react";
import type { ActiveCellStore } from "./active-cell";
import { cellState } from "./entering";
import {
  enteredRow,
  type GridTarget,
  showsSlash,
  STATE_TEXT,
  targetText,
} from "./grid-layout";
import type { GridTooltipHandle } from "./grid-tooltip";
import { StatsGridCell, StatsGridPlayerCell } from "./stats-grid-cell";
import { useRowEntering, useStatEntry } from "./use-stat-entry";
import { useStatsRow } from "./use-stats-store";

export type NamedTarget<T> = GridTarget<T> & { name: string };

export function useSpokenValue() {
  const t = useTranslations();
  return ({ kind }: Pick<GridTarget<never>, "kind">, text: string): string => {
    if (text === "") return t("stats.grid.noValue");
    return kind === "flag" ? t("common.labels.yes") : text;
  };
}

export function useShownStats<K extends StatCategoryKey>(category: K, playerId: string) {
  const server: StatsFragment<K> | null = useStatsRow(category, playerId)?.server ?? null;
  const entering = useRowEntering(category, playerId);
  const entered = enteredRow(STAT_CATEGORIES[category].definition, server, entering);
  return {
    entering,
    statsFor: ({ input }: Pick<GridTarget<never>, "input">) => (input === null ? server : entered),
  };
}

interface StatsGridRowProps<K extends StatCategoryKey> {
  category: K;
  player: UserRef;
  isYou: boolean;
  canEdit: boolean;
  targets: readonly NamedTarget<StatsFragment<K>>[];
  best: string;
  activeCell: ActiveCellStore;
  tooltip: GridTooltipHandle;
  problemId: string;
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
  problemId,
}: StatsGridRowProps<K>) {
  const { entering, statsFor } = useShownStats(category, player.id);
  const problems = useStatEntry().problems(category, player.id);
  const bestTargets = best.split(" ");
  const t = useTranslations();
  const format = useFormatter();
  const spoken = useSpokenValue();

  return (
    <tr className="group/row">
      <StatsGridPlayerCell
        activeCell={activeCell}
        tooltip={tooltip}
        player={player}
        isYou={isYou}
      />
      {targets.map((target) => {
        const stats = statsFor(target);
        const input = canEdit ? target.input : null;
        const text = targetText(target, stats, format, input !== null);
        const problem = problems[target.id];
        const state = cellState(entering, player.id, target.id, problem);
        const label = t("stats.grid.cell", {
          player: player.displayName,
          stat: target.name,
          value: spoken(target, text),
        });
        return (
          <StatsGridCell
            key={target.id}
            category={category}
            activeCell={activeCell}
            rowKey={player.id}
            targetId={target.id}
            kind={target.kind}
            text={text}
            slash={showsSlash(target, stats)}
            label={
              state === "saved"
                ? label
                : t("stats.grid.cellState", { cell: label, state: t(STATE_TEXT[state]) })
            }
            best={bestTargets.includes(target.id)}
            input={input}
            state={state}
            problemId={problem ? problemId : null}
          />
        );
      })}
    </tr>
  );
}

export const StatsGridRow = memo(Row) as typeof Row;

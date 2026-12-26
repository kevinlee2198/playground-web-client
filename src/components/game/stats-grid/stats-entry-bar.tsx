"use client";

import { Button } from "@/components/ui/button";
import { TypographyMuted } from "@/components/ui/typography";
import {
  STAT_CATEGORIES,
  type StatCategoryKey,
  type StatsFragment,
} from "@/lib/stats/categories";
import { formatStat } from "@/lib/stats/definition";
import type { UserRef } from "@/lib/types/game";
import { cn } from "@/lib/utils";
import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";
import { type ActiveCellStore, useActiveCell } from "./active-cell";
import { type CellProblem, isNumberKind, LIMITS, type NumberKind } from "./entering";
import { enteredRow, type GridMatrix, STATE_TEXT, targetText } from "./grid-layout";
import { inputAt } from "./grid-navigation";
import { type NamedTarget, useSpokenValue } from "./stats-grid-row";
import { useGridEntering, useRowEntering, useStatEntry } from "./use-stat-entry";
import { useStatsRow } from "./use-stats-store";

const COUNT_BUTTONS = [
  { by: -1, text: "−1", label: "stats.grid.take", outLabel: "stats.grid.takeOut" },
  { by: 1, text: "+1", label: "stats.grid.add", outLabel: "stats.grid.addOut" },
] as const;

interface ChosenCellProps<K extends StatCategoryKey> {
  category: K;
  player: UserRef;
  target: NamedTarget<StatsFragment<K>>;
  isEditable: boolean;
}

function ChosenCell<K extends StatCategoryKey>({
  category,
  player,
  target,
  isEditable,
}: ChosenCellProps<K>) {
  const t = useTranslations("stats.grid");
  const format = useFormatter();
  const spoken = useSpokenValue();
  const server: StatsFragment<K> | null = useStatsRow(category, player.id)?.server ?? null;
  const entering = useRowEntering(category, player.id);
  const stats =
    target.input === null
      ? server
      : enteredRow(STAT_CATEGORIES[category].definition, server, entering);
  return t.rich("chosen", {
    player: player.displayName,
    stat: target.name,
    value: spoken(target, targetText(target, stats, format, isEditable)),
    name: (chunks) => (
      <TypographyMuted as="span" className="truncate">
        {chunks}
      </TypographyMuted>
    ),
    number: (chunks) => (
      <TypographyMuted as="span" className="shrink-0 font-medium text-foreground tabular-nums">
        {chunks}
      </TypographyMuted>
    ),
  });
}

interface StatsEntryBarProps<K extends StatCategoryKey> {
  category: K;
  players: readonly UserRef[];
  matrix: GridMatrix;
  targets: readonly NamedTarget<StatsFragment<K>>[];
  activeCell: ActiveCellStore;
  focusActiveCell: () => void;
  problemId: string;
}

export function StatsEntryBar<K extends StatCategoryKey>({
  category,
  players,
  matrix,
  targets,
  activeCell,
  focusActiveCell,
  problemId,
}: StatsEntryBarProps<K>) {
  const t = useTranslations();
  const format = useFormatter();
  const { goOn, tap } = useStatEntry();
  const { state, canRetry, problems } = useGridEntering(category, players);
  const { rowKey, targetId } = useActiveCell(activeCell);
  const player = players.find(({ id }) => id === rowKey);
  const target = targets.find(({ id }) => id === targetId);
  const input = inputAt(matrix, { rowKey, targetId });
  const canCount = isNumberKind(input);
  const [isOnCountButton, setIsOnCountButton] = useState(false);
  const roster = players.map(({ id }) => id).join(" ");
  const [enteredIn, setEnteredIn] = useState<string | null>(null);
  if (state !== "saved" && enteredIn !== roster) setEnteredIn(roster);

  const shown =
    problems.find(({ userId, field }) => userId === rowKey && field === targetId) ?? problems[0];

  const targetOf = (field: string) => targets.find(({ id }) => id === field)!;
  const namesOf = (fields: readonly string[]) =>
    format.list(fields.map((field) => targetOf(field).name));

  function problemText(field: string, problem: CellProblem): string {
    if (problem === "innings") return t("stats.grid.problems.innings");
    if (problem === "range") {
      const { min, max } = LIMITS[targetOf(field).input as NumberKind];
      return t("stats.grid.problems.number", {
        min: formatStat(min, undefined, format),
        max: formatStat(max, undefined, format),
      });
    }
    return problem.kind === "notMore"
      ? t("stats.grid.problems.notMore", {
          count: problem.parts.length,
          stats: namesOf(problem.parts),
          limit: targetOf(problem.limit).name,
        })
      : t("stats.grid.problems.atMostOne", { stats: namesOf(problem.flags) });
  }

  function retry() {
    goOn(category);
    focusActiveCell();
  }

  function count(by: 1 | -1) {
    if (activeCell.openCell()) focusActiveCell();
    tap(category, rowKey, targetId, by);
  }

  return (
    <div className="@container touch-manipulation space-y-1 border-t px-4 py-2">
      <div className="flex min-h-9 items-center gap-2 pointer-coarse:min-h-11">
        {state === "saving" ? <TypographyMuted>{t(STATE_TEXT.saving)}</TypographyMuted> : null}
        <div
          role="status"
          className={cn(shown && "sr-only", canRetry && "@max-xs:sr-only")}
        >
          {enteredIn === roster && state !== "saving" ? (
            <TypographyMuted className={state === "notSaved" ? "text-destructive" : undefined}>
              {t(STATE_TEXT[state])}
            </TypographyMuted>
          ) : null}
        </div>
        {canRetry ? (
          <Button
            variant="outline"
            size="sm"
            className="pointer-coarse:h-11"
            onMouseDown={(event) => event.preventDefault()}
            onClick={retry}
          >
            {t("common.actions.retry")}
          </Button>
        ) : null}
        <div
          aria-live={isOnCountButton ? "polite" : "off"}
          className="flex min-w-0 flex-1 justify-end gap-1"
        >
          {player && target ? (
            <ChosenCell
              category={category}
              player={player}
              target={target}
              isEditable={canCount}
            />
          ) : null}
        </div>
        <div
          className="flex gap-2"
          onMouseDown={(event) => event.preventDefault()}
          onFocus={() => setIsOnCountButton(true)}
          onBlur={() => setIsOnCountButton(false)}
        >
          {COUNT_BUTTONS.map(({ by, text, label, outLabel }) => (
            <Button
              key={by}
              variant="outline"
              className="min-w-11 tabular-nums pointer-coarse:h-11"
              aria-label={
                player && target
                  ? t(input === "innings" ? outLabel : label, {
                      stat: target.name,
                      player: player.displayName,
                    })
                  : undefined
              }
              disabled={!canCount}
              focusableWhenDisabled
              onClick={() => count(by)}
            >
              {text}
            </Button>
          ))}
        </div>
      </div>
      {shown ? (
        <TypographyMuted id={problemId} className="wrap-anywhere text-destructive">
          {t("stats.grid.problem", {
            player: players.find(({ id }) => id === shown.userId)!.displayName,
            stat: targetOf(shown.field).name,
            problem: problemText(shown.field, shown.problem),
          })}
        </TypographyMuted>
      ) : null}
    </div>
  );
}

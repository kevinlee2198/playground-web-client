"use client";

import { Button } from "@/components/ui/button";
import { TypographyMuted } from "@/components/ui/typography";
import type { StatCategoryKey } from "@/lib/stats/categories";
import { formatStat } from "@/lib/stats/definition";
import type { UserRef } from "@/lib/types/game";
import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";
import { type ActiveCellStore, useActiveCell } from "./active-cell";
import { type CellProblem, LIMITS, type NumberKind } from "./entering";
import { STATE_TEXT } from "./grid-layout";
import type { NamedTarget } from "./stats-grid-row";
import { useGridEntering, useStatEntry } from "./use-stat-entry";

interface StatsEntryBarProps {
  category: StatCategoryKey;
  players: readonly UserRef[];
  targets: readonly Pick<NamedTarget<never>, "id" | "name" | "input">[];
  activeCell: ActiveCellStore;
  focusActiveCell: () => void;
  problemId: string;
}

export function StatsEntryBar({
  category,
  players,
  targets,
  activeCell,
  focusActiveCell,
  problemId,
}: StatsEntryBarProps) {
  const t = useTranslations();
  const format = useFormatter();
  const { goOn } = useStatEntry();
  const { state, canRetry, problems } = useGridEntering(category, players);
  const { rowKey, targetId } = useActiveCell(activeCell);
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

  return (
    <div className="touch-manipulation space-y-1 border-t px-4 py-2">
      <div className="flex min-h-9 items-center gap-2 pointer-coarse:min-h-11">
        {state === "saving" ? <TypographyMuted>{t(STATE_TEXT.saving)}</TypographyMuted> : null}
        <div role="status" className={shown ? "sr-only" : undefined}>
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
            className="ml-auto pointer-coarse:h-11"
            onMouseDown={(event) => event.preventDefault()}
            onClick={retry}
          >
            {t("common.actions.retry")}
          </Button>
        ) : null}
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

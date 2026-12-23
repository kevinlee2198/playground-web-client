"use client";

import { TooltipTrigger } from "@/components/ui/tooltip";
import { TypographyMuted } from "@/components/ui/typography";
import { UserAvatar } from "@/components/ui/user-avatar";
import type { UserRef } from "@/lib/types/game";
import { cn } from "@/lib/utils";
import { useTranslations } from "next-intl";
import { type ActiveCellStore, useTabIndex } from "./active-cell";
import { type GridTarget, PLAYER_COLUMN } from "./grid-layout";
import type { GridTooltipHandle } from "./grid-tooltip";

export const CELL =
  "h-(--grid-row-height) border-b px-2 text-sm max-lg:scroll-mb-[calc(4rem+env(safe-area-inset-bottom))] focus-within:bg-card focus-within:outline-2 focus-within:-outline-offset-2 focus-within:outline-ring group-last/row:border-b-0 pointer-coarse:text-base";
export const NUMBER_CELL = "text-right whitespace-nowrap tabular-nums";
export const PINNED_CELL =
  "pinned-edge sticky left-0 w-px bg-card text-left font-normal scroll-ml-[calc(var(--grid-player-width)*-1)]";
const PINNED_CONTENT = "w-[calc(var(--grid-player-width)-1rem)]";

const PRINTED = "cursor-default font-normal text-muted-foreground";
const WRITABLE = "cursor-cell font-medium text-foreground transition-none hover:bg-muted";
const BEST = "font-semibold text-primary";

const PAIR_CELL = {
  made: "pr-0",
  attempted: "w-px pl-0",
  number: "",
  flag: "",
} as const satisfies Record<GridTarget<never>["kind"], string>;

interface StatsGridCellProps {
  activeCell: ActiveCellStore;
  rowKey: string;
  targetId: string;
  kind: GridTarget<never>["kind"];
  text: string;
  label: string;
  best: boolean;
  writable: boolean;
}

export function StatsGridCell({
  activeCell,
  rowKey,
  targetId,
  kind,
  text,
  label,
  best,
  writable,
}: StatsGridCellProps) {
  return (
    <td
      role="gridcell"
      tabIndex={useTabIndex(activeCell, rowKey, targetId)}
      aria-label={label}
      aria-readonly={!writable}
      className={cn(
        CELL,
        NUMBER_CELL,
        PAIR_CELL[kind],
        writable ? WRITABLE : PRINTED,
        best && BEST,
      )}
    >
      {text}
      {kind === "made" && text !== "" ? <span aria-hidden="true">/</span> : null}
    </td>
  );
}

interface StatsGridPlayerCellProps {
  activeCell: ActiveCellStore;
  tooltip: GridTooltipHandle;
  player: UserRef;
  isYou: boolean;
}

export function StatsGridPlayerCell({
  activeCell,
  tooltip,
  player,
  isYou,
}: StatsGridPlayerCellProps) {
  const t = useTranslations("common");
  return (
    <TooltipTrigger
      handle={tooltip}
      payload={{ text: player.displayName, translate: "no" }}
      render={
        <th
          scope="row"
          role="rowheader"
          tabIndex={useTabIndex(activeCell, player.id, PLAYER_COLUMN)}
          className={cn(CELL, PINNED_CELL, "z-10 pointer-coarse:select-none")}
        />
      }
    >
      <span className={cn("flex items-center gap-2", PINNED_CONTENT)}>
        <span aria-hidden="true" className="pointer-events-none shrink-0">
          <UserAvatar user={player} size="sm" loading="lazy" />
        </span>
        <span data-truncate translate="no" className="min-w-0 truncate">
          {player.displayName}
        </span>
        {isYou ? (
          <>
            {" "}
            <TypographyMuted as="span" className="shrink-0">
              {t("labels.you")}
            </TypographyMuted>
          </>
        ) : null}
      </span>
    </TooltipTrigger>
  );
}

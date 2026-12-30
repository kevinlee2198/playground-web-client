"use client";

import { TooltipTrigger } from "@/components/ui/tooltip";
import { TypographyMuted } from "@/components/ui/typography";
import { PlainAvatar, UserAvatar } from "@/components/ui/user-avatar";
import type { StatCategoryKey } from "@/features/stats/categories";
import type { InputKind } from "@/features/stats/definition";
import { cn } from "@/lib/utils";
import { useTranslations } from "next-intl";
import { type ActiveCellStore, useEditing, useTabIndex } from "./active-cell";
import { CellEditor } from "./cell-editor";
import { type CellState, isNumberKind } from "./entering";
import { type GridTarget, PLAYER_COLUMN } from "./grid-layout";
import type { GridTooltipHandle } from "./grid-tooltip";
import type { GridPlayer } from "./rows";

export const CELL =
  "h-(--grid-row-height) border-b px-2 text-sm max-lg:scroll-mb-[calc(4rem+env(safe-area-inset-bottom))] focus-within:bg-card focus-within:outline-2 focus-within:-outline-offset-2 focus-within:outline-ring group-last/row:border-b-0 pointer-coarse:text-base";
export const NUMBER_CELL = "text-right whitespace-nowrap tabular-nums";
export const PINNED_CELL =
  "pinned-edge sticky left-0 w-px bg-card text-left font-normal scroll-ml-[calc(var(--grid-player-width)*-1)]";
const PINNED_CONTENT = "w-[calc(var(--grid-player-width)-1rem)]";

const PRINTED = "cursor-default font-normal text-muted-foreground";
const WRITABLE = "relative min-w-11 cursor-cell font-medium text-foreground transition-none hover:bg-muted";
const BEST = "font-semibold text-primary";

const MARK = {
  saving: "border-muted-foreground",
  notSaved: "border-destructive bg-destructive",
} as const satisfies Record<Exclude<CellState, "saved">, string>;

const PAIR_CELL = {
  made: "scroll-mr-11 pr-0",
  attempted: "w-px pl-0 text-left",
  number: "",
  flag: "",
} as const satisfies Record<GridTarget<never>["kind"], string>;

interface StatsGridCellProps {
  category: StatCategoryKey;
  activeCell: ActiveCellStore;
  rowKey: string;
  targetId: string;
  kind: GridTarget<never>["kind"];
  text: string;
  slash: boolean;
  label: string;
  best: boolean;
  input: InputKind | null;
  state: CellState;
  problemId: string | null;
}

export function StatsGridCell({
  category,
  activeCell,
  rowKey,
  targetId,
  kind,
  text,
  slash,
  label,
  best,
  input,
  state,
  problemId,
}: StatsGridCellProps) {
  const activeTabIndex = useTabIndex(activeCell, rowKey, targetId);
  const editing = useEditing(activeCell, rowKey, targetId);
  const isOpen = editing !== null && isNumberKind(input);
  const tabIndex = isOpen ? -1 : activeTabIndex;
  return (
    <td
      role="gridcell"
      tabIndex={tabIndex}
      aria-label={label}
      aria-readonly={input === null}
      aria-invalid={problemId !== null || undefined}
      aria-describedby={problemId !== null && tabIndex === 0 ? problemId : undefined}
      className={cn(
        CELL,
        NUMBER_CELL,
        PAIR_CELL[kind],
        input === null ? PRINTED : WRITABLE,
        best && BEST,
      )}
    >
      {text}
      {slash ? <span aria-hidden="true">/</span> : null}
      {state === "saved" ? null : (
        <span
          aria-hidden="true"
          data-state={state}
          className={cn("absolute top-1 right-1 size-1.5 rounded-full border", MARK[state])}
        />
      )}
      {isOpen ? (
        <CellEditor
          activeCell={activeCell}
          category={category}
          rowKey={rowKey}
          targetId={targetId}
          kind={input}
          firstText={editing.text}
          label={label}
          problemId={problemId}
        />
      ) : null}
    </td>
  );
}

interface StatsGridPlayerCellProps {
  activeCell: ActiveCellStore;
  tooltip: GridTooltipHandle;
  player: GridPlayer;
  isYou: boolean;
}

export function StatsGridPlayerCell({
  activeCell,
  tooltip,
  player,
  isYou,
}: StatsGridPlayerCellProps) {
  const t = useTranslations("common");
  const { person, name, distinctName } = player;
  const isDistinct = name === distinctName;
  const translate = person.name === null ? undefined : "no";
  return (
    <TooltipTrigger
      handle={tooltip}
      payload={{ text: name, translate }}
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
          {person.user ? (
            <UserAvatar user={person.user} size="sm" loading="lazy" />
          ) : (
            <PlainAvatar size="sm" />
          )}
        </span>
        <span
          data-truncate
          aria-hidden={!isDistinct || undefined}
          translate={translate}
          className="min-w-0 truncate"
        >
          {name}
        </span>
        {isDistinct ? null : <span className="sr-only">{distinctName}</span>}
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

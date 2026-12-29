"use client";

import { Card } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader } from "@/components/ui/empty";
import { TypographyMuted } from "@/components/ui/typography";
import { isFocusLost } from "@/lib/focused-control";
import {
  STAT_CATEGORIES,
  type StatCategoryKey,
  type StatsFragment,
} from "@/features/stats/categories";
import type { NumberStatKey } from "@/features/stats/definition";
import type { StatSort } from "@/features/stats/sort";
import type { UserRef } from "@/lib/types/game";
import { useTranslations } from "next-intl";
import {
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createActiveCellStore } from "./active-cell";
import { isNumberKind } from "./entering";
import { gridLayout, gridMatrix, PLAYER_COLUMN } from "./grid-layout";
import {
  type ActiveCell,
  cellAt,
  type GridKey,
  inputAt,
  positionOf,
  resolveKey,
} from "./grid-navigation";
import { GridTooltip, useGridTooltip } from "./grid-tooltip";
import { canEditRow, isOwnRow, type StatsViewer } from "./rows";
import { StatsEntryBar } from "./stats-entry-bar";
import { StatsGridHeader } from "./stats-grid-header";
import { StatsGridRow } from "./stats-grid-row";
import { useStatEntry } from "./use-stat-entry";
import { useBestStats, useCategoryRowIds, useSteadyOrder } from "./use-stats-store";
import { useLongPress } from "./use-long-press";

interface StatsGridProps<K extends StatCategoryKey> {
  category: K;
  labelledBy: string;
  players: readonly UserRef[];
  onlyGuests: boolean;
  viewer: StatsViewer;
  sort: StatSort<StatsFragment<K>> | null;
  onSort: (key: NumberStatKey<StatsFragment<K>>) => void;
}

export function StatsGrid<K extends StatCategoryKey>({
  category,
  labelledBy,
  players,
  onlyGuests,
  viewer,
  sort,
  onSort,
}: StatsGridProps<K>) {
  const liveRowIds = useCategoryRowIds(category, sort, { players, viewer });
  const canEnter = players.some(({ id }) => canEditRow(viewer, id));
  const rowIds = useSteadyOrder(liveRowIds, sort, canEnter);
  return (
    <Card className="gap-0 py-0">
      {rowIds.length === 0 ? (
        <Empty className="border-none">
          <EmptyHeader>
            <EmptyDescription>
              <NoStats needsAccounts={viewer.enterStats && onlyGuests} />
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <GridTable
          category={category}
          labelledBy={labelledBy}
          players={players}
          rowIds={rowIds}
          viewer={viewer}
          sort={sort}
          onSort={onSort}
        />
      )}
    </Card>
  );
}

export function NoStats({ needsAccounts }: { needsAccounts: boolean }) {
  const t = useTranslations("stats");
  return needsAccounts ? t("grid.empty.noAccounts") : t("noStats");
}

interface GridTableProps<K extends StatCategoryKey> extends Omit<StatsGridProps<K>, "onlyGuests"> {
  rowIds: readonly string[];
}

function visibleRows(container: HTMLElement, table: HTMLTableElement): number {
  const rowHeight = table.rows[0].offsetHeight;
  return Math.max(1, Math.floor(container.clientHeight / rowHeight) - 1);
}

function isPlainSpace({ key, ctrlKey, metaKey, shiftKey, altKey }: GridKey): boolean {
  return key === " " && !(ctrlKey || metaKey || shiftKey || altKey);
}

function isTouchScreen(): boolean {
  return window.matchMedia("(pointer: coarse)").matches;
}

function GridTable<K extends StatCategoryKey>({
  category,
  labelledBy,
  players,
  rowIds,
  viewer,
  sort,
  onSort,
}: GridTableProps<K>) {
  const { definition } = STAT_CATEGORIES[category];
  const labelOf = useTranslations(`stats.${definition.namespace}`);
  const nameOf = useTranslations(`stats.names.${definition.namespace}`);
  const t = useTranslations("stats.grid");
  const statEntry = useStatEntry();
  const container = useRef<HTMLDivElement>(null);
  const table = useRef<HTMLTableElement>(null);
  const body = useRef<HTMLTableSectionElement>(null);
  const tooltip = useGridTooltip();
  const problemId = useId();
  const helpId = useId();
  const isTabReleased = useRef(false);
  const opensOnClick = useRef(false);
  const holdsFocus = useRef(false);

  const layout = useMemo(() => gridLayout(definition), [definition]);
  const columns = useMemo(
    () =>
      layout.columns.map((column) => ({
        ...column,
        label: labelOf(column.id),
        name: nameOf(column.id),
      })),
    [layout, labelOf, nameOf],
  );
  const targets = useMemo(
    () => layout.targets.map((target) => ({ ...target, name: nameOf(target.id) })),
    [layout, nameOf],
  );
  const best = useBestStats(
    category,
    layout.columns.flatMap(({ sortKey }) => sortKey ?? []),
    { players, viewer },
  );
  const playersById = useMemo(
    () => new Map(players.map((player) => [player.id, player])),
    [players],
  );
  const matrix = useMemo(() => {
    const editableRows = new Set(rowIds.filter((id) => canEditRow(viewer, id)));
    return gridMatrix(layout, rowIds, editableRows);
  }, [layout, rowIds, viewer]);
  const hasEditableRow = matrix.editableRows.size > 0;
  const [activeCell] = useState(() =>
    createActiveCellStore({ rowKey: rowIds[0], targetId: PLAYER_COLUMN }),
  );

  const longPress = useLongPress((target) => {
    const trigger = target.closest("[data-slot=tooltip-trigger]");
    if (trigger) tooltip.open(trigger.id);
  });

  const takeBackLostFocus = useEffectEvent(() => {
    if (!holdsFocus.current || !isFocusLost()) return;
    const open = activeCell.openCell();
    if (open) activeCell.stopEditing(open);
    focusCell(activeCell.get());
  });

  useLayoutEffect(() => {
    if (positionOf(matrix, activeCell.get()) === null) {
      activeCell.set({ rowKey: matrix.rowKeys[0], targetId: PLAYER_COLUMN });
    }
    takeBackLostFocus();
  }, [matrix, activeCell]);

  useLayoutEffect(() => {
    const focused = document.activeElement;
    if (body.current?.contains(focused)) {
      focused?.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  }, [sort]);

  useEffect(() => {
    const scroller = container.current;
    if (!scroller) return;
    const markScrolled = () =>
      scroller.toggleAttribute("data-scrolled-x", scroller.scrollLeft !== 0);
    markScrolled();
    scroller.addEventListener("scroll", markScrolled, { passive: true });
    return () => scroller.removeEventListener("scroll", markScrolled);
  }, []);

  function focusCell(target: ActiveCell) {
    const position = positionOf(matrix, target);
    const cell = position && table.current?.rows[position.row]?.cells[position.index];
    if (!cell) return;
    (cell.querySelector("button") ?? cell).focus({ preventScroll: true });
    cell.scrollIntoView({ block: "nearest", inline: "nearest" });
  }

  function sortBy(columnId: string) {
    const key = layout.columns.find(({ id }) => id === columnId)?.sortKey;
    if (key) onSort(key);
  }

  function cellOf(target: EventTarget): ActiveCell | null {
    if (!(target instanceof Element)) return null;
    const cell = target.closest<HTMLTableCellElement>("th, td");
    const row = cell?.closest("tr");
    return cell && row ? cellAt(matrix, { row: row.rowIndex, index: cell.cellIndex }) : null;
  }

  function enter({ rowKey, targetId }: ActiveCell, value: true | null) {
    if (statEntry.shown(category, rowKey, targetId) === value) return;
    statEntry.enter(category, rowKey, targetId, value);
  }

  function toggle(cell: ActiveCell) {
    const isYes = statEntry.shown(category, cell.rowKey, cell.targetId) === true;
    enter(cell, isYes ? null : true);
  }

  function isNumberCell(cell: ActiveCell | null): cell is ActiveCell {
    return cell !== null && isNumberKind(inputAt(matrix, cell));
  }

  function handleFocus({ target }: FocusEvent<HTMLTableElement>) {
    isTabReleased.current = false;
    const focused = cellOf(target);
    if (focused) activeCell.set(focused);
  }

  function handleBlur({ target }: FocusEvent<HTMLDivElement>) {
    holdsFocus.current = document.activeElement === target;
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTableElement>) {
    const focused = cellOf(event.target);
    if (!focused || !container.current || !table.current) return;
    const intent = resolveKey(
      event,
      focused,
      matrix,
      {
        visibleRows: visibleRows(container.current, table.current),
        isTyping: activeCell.editing(focused) !== null,
        isTabReleased: isTabReleased.current,
        isTouch: isTouchScreen(),
      },
    );
    switch (intent.kind) {
      case "move":
        event.preventDefault();
        focusCell(intent.to);
        return;
      case "sort":
        event.preventDefault();
        if (!event.repeat) sortBy(intent.columnId);
        return;
      case "edit":
        event.preventDefault();
        activeCell.edit(intent.to, intent.text);
        return;
      case "typeOver": {
        event.preventDefault();
        activeCell.edit(intent.to, null);
        const field = document.activeElement;
        if (field instanceof HTMLInputElement) field.select();
        return;
      }
      case "set":
        event.preventDefault();
        enter(focused, intent.value);
        return;
      case "tap":
        event.preventDefault();
        statEntry.tap(category, focused.rowKey, focused.targetId, intent.by);
        return;
      case "toggle":
        event.preventDefault();
        if (!event.repeat) toggle(focused);
        return;
      case "cancel":
        event.preventDefault();
        activeCell.stopEditing(focused);
        focusCell(focused);
        return;
      case "release":
        isTabReleased.current = true;
        return;
      case "leave":
        focusCell(focused);
        return;
      case "none":
        if (isPlainSpace(event)) event.preventDefault();
        return;
    }
  }

  function handleKeyUp(event: KeyboardEvent<HTMLTableElement>) {
    if (event.key === " ") event.preventDefault();
  }

  function handleMouseDown(event: MouseEvent<HTMLTableElement>) {
    if (!(event.target instanceof Element)) return;
    const isSort = event.target.closest("button") !== null;
    const pressed = cellOf(event.target);
    const goesOnTyping =
      activeCell.openCell() !== null &&
      isTouchScreen() &&
      isNumberCell(pressed) &&
      !activeCell.editing(pressed);
    if (goesOnTyping || (isSort && body.current?.contains(document.activeElement))) {
      event.preventDefault();
    }
    opensOnClick.current =
      goesOnTyping || event.target.closest("td") === document.activeElement;
  }

  function handleClick({ target }: MouseEvent<HTMLTableElement>) {
    const pressed = cellOf(target);
    if (!pressed || activeCell.editing(pressed)) return;
    if (inputAt(matrix, pressed) === "flag") toggle(pressed);
    else if (opensOnClick.current && isNumberCell(pressed)) activeCell.edit(pressed, null);
  }

  return (
    <div
      onFocus={() => {
        holdsFocus.current = true;
      }}
      onBlur={handleBlur}
    >
      <div
        ref={container}
        tabIndex={-1}
        className="max-h-[70dvh] touch-manipulation scroll-pt-(--grid-row-height) scroll-pl-(--grid-player-width) overflow-auto overscroll-x-contain [--grid-player-width:9rem] [--grid-row-height:2.25rem] sm:[--grid-player-width:12rem] pointer-coarse:[--grid-row-height:calc(2.75rem+1px)]"
      >
        <table
          ref={table}
          role="grid"
          aria-labelledby={labelledBy}
          aria-describedby={hasEditableRow ? helpId : undefined}
          data-editable={hasEditableRow || undefined}
          className="group/grid w-full border-separate border-spacing-0"
          onFocus={handleFocus}
          onKeyDown={handleKeyDown}
          onKeyUp={handleKeyUp}
          onMouseDown={handleMouseDown}
          onClick={handleClick}
          {...longPress}
        >
          <StatsGridHeader
            columns={columns}
            sort={sort}
            onSort={sortBy}
            activeCell={activeCell}
            tooltip={tooltip}
          />
          <tbody ref={body}>
            {rowIds.flatMap((id) => playersById.get(id) ?? []).map((player) => (
              <StatsGridRow
                key={player.id}
                category={category}
                player={player}
                isYou={isOwnRow(viewer, player.id)}
                canEdit={matrix.editableRows.has(player.id)}
                targets={targets}
                best={best[player.id] ?? ""}
                activeCell={activeCell}
                tooltip={tooltip}
                problemId={problemId}
              />
            ))}
          </tbody>
        </table>
      </div>
      <GridTooltip handle={tooltip} />
      {hasEditableRow ? (
        <>
          <TypographyMuted id={helpId} className="hidden">
            {t("help")}
          </TypographyMuted>
          <StatsEntryBar
            category={category}
            players={players}
            matrix={matrix}
            targets={targets}
            activeCell={activeCell}
            focusActiveCell={() => focusCell(activeCell.get())}
            problemId={problemId}
          />
        </>
      ) : null}
    </div>
  );
}

"use client";

import { Card } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader } from "@/components/ui/empty";
import type { NumberStatKey, StatsDefinition } from "@/lib/stats/definition";
import type { StatSort } from "@/lib/stats/sort";
import type { UserRef } from "@/lib/types/game";
import type { StatsNode, UserStatsRow } from "@/lib/types/stats/base";
import { useTranslations } from "next-intl";
import {
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createActiveCellStore } from "./active-cell";
import { gridLayout, gridMatrix, PLAYER_COLUMN } from "./grid-layout";
import {
  type ActiveCell,
  cellAt,
  type GridKey,
  type GridPosition,
  positionOf,
  resolveKey,
} from "./grid-navigation";
import { GridTooltip, useGridTooltip } from "./grid-tooltip";
import {
  canEditRow,
  columnMaxima,
  type GridRow,
  gridRows,
  orderRows,
  type StatsViewer,
} from "./rows";
import { StatsGridHeader } from "./stats-grid-header";
import { StatsGridRow } from "./stats-grid-row";
import { useLongPress } from "./use-long-press";

const STAT_ENTRY_ENABLED: boolean = false;

interface StatsGridProps<T extends StatsNode> {
  definition: StatsDefinition<T>;
  labelledBy: string;
  players: readonly UserRef[];
  onlyGuests: boolean;
  stats: readonly UserStatsRow<T>[];
  viewer: StatsViewer;
  sort: StatSort<T> | null;
  onSort: (key: NumberStatKey<T>) => void;
}

export function StatsGrid<T extends StatsNode>({
  definition,
  labelledBy,
  players,
  onlyGuests,
  stats,
  viewer,
  sort,
  onSort,
}: StatsGridProps<T>) {
  const rows = useMemo(
    () => gridRows({ definition, players, stats, viewer }),
    [definition, players, stats, viewer],
  );
  return (
    <Card className="gap-0 py-0">
      {rows.length === 0 ? (
        <Empty className="border-none">
          <EmptyHeader>
            <EmptyDescription>
              <NoStats needsAccounts={viewer.enterStats && onlyGuests} />
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <GridTable
          definition={definition}
          labelledBy={labelledBy}
          rows={rows}
          viewer={viewer}
          sort={sort}
          onSort={onSort}
        />
      )}
    </Card>
  );
}

export function NoStats({ needsAccounts }: { needsAccounts: boolean }) {
  const t = useTranslations("game.stats");
  return needsAccounts ? t("grid.empty.noAccounts") : t("noStats");
}

interface GridTableProps<T> {
  definition: StatsDefinition<T>;
  labelledBy: string;
  rows: readonly GridRow<T>[];
  viewer: StatsViewer;
  sort: StatSort<T> | null;
  onSort: (key: NumberStatKey<T>) => void;
}

function visibleRows(container: HTMLElement, table: HTMLTableElement): number {
  const rowHeight = table.rows[0].offsetHeight;
  return Math.max(1, Math.floor(container.clientHeight / rowHeight) - 1);
}

function isPlainSpace({ key, ctrlKey, metaKey, shiftKey, altKey }: GridKey): boolean {
  return key === " " && !(ctrlKey || metaKey || shiftKey || altKey);
}

function GridTable<T>({
  definition,
  labelledBy,
  rows,
  viewer,
  sort,
  onSort,
}: GridTableProps<T>) {
  const labelOf = useTranslations(`game.stats.${definition.namespace}`);
  const nameOf = useTranslations(`game.stats.names.${definition.namespace}`);
  const container = useRef<HTMLDivElement>(null);
  const table = useRef<HTMLTableElement>(null);
  const body = useRef<HTMLTableSectionElement>(null);
  const tooltip = useGridTooltip();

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
  const maxima = useMemo(
    () => columnMaxima(rows, layout.columns.flatMap(({ sortKey }) => sortKey ?? [])),
    [rows, layout],
  );
  const ordered = useMemo(() => orderRows(rows, sort), [rows, sort]);
  const matrix = useMemo(
    () => gridMatrix(layout, ordered.map(({ player }) => player.id)),
    [layout, ordered],
  );
  const [activeCell] = useState(() =>
    createActiveCellStore({ rowKey: ordered[0].player.id, targetId: PLAYER_COLUMN }),
  );

  const longPress = useLongPress((target) => {
    const trigger = target.closest("[data-slot=tooltip-trigger]");
    if (trigger) tooltip.open(trigger.id);
  });

  useLayoutEffect(() => {
    if (positionOf(matrix, activeCell.get()) === null) {
      activeCell.set({ rowKey: matrix.rowKeys[0], targetId: PLAYER_COLUMN });
    }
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

  function focusCell({ row, index }: GridPosition) {
    const cell = table.current?.rows[row]?.cells[index];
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

  function handleFocus({ target }: FocusEvent<HTMLTableElement>) {
    const focused = cellOf(target);
    if (focused) activeCell.set(focused);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTableElement>) {
    const focused = cellOf(event.target);
    if (!focused || !container.current || !table.current) return;
    const intent = resolveKey(
      event,
      focused,
      matrix,
      visibleRows(container.current, table.current),
    );
    switch (intent.kind) {
      case "move": {
        event.preventDefault();
        const position = positionOf(matrix, intent.to);
        if (position) focusCell(position);
        return;
      }
      case "sort":
        event.preventDefault();
        if (!event.repeat) sortBy(intent.columnId);
        return;
      case "none":
        if (isPlainSpace(event)) event.preventDefault();
        return;
    }
  }

  function handleKeyUp(event: KeyboardEvent<HTMLTableElement>) {
    if (event.key === " ") event.preventDefault();
  }

  function keepFocusOnPlayer(event: MouseEvent<HTMLTableElement>) {
    const isSort = event.target instanceof Element && event.target.closest("button") !== null;
    if (isSort && body.current?.contains(document.activeElement)) event.preventDefault();
  }

  return (
    <>
      <div
        ref={container}
        tabIndex={-1}
        className="max-h-[70dvh] touch-manipulation scroll-pt-(--grid-row-height) scroll-pl-(--grid-player-width) overflow-auto overscroll-x-contain [--grid-player-width:9rem] [--grid-row-height:2.25rem] sm:[--grid-player-width:12rem] pointer-coarse:[--grid-row-height:calc(2.75rem+1px)]"
      >
        <table
          ref={table}
          role="grid"
          aria-labelledby={labelledBy}
          className="w-full border-separate border-spacing-0"
          onFocus={handleFocus}
          onKeyDown={handleKeyDown}
          onKeyUp={handleKeyUp}
          onMouseDown={keepFocusOnPlayer}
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
            {ordered.map(({ player, stats, isYou }) => (
              <StatsGridRow
                key={player.id}
                player={player}
                stats={stats}
                isYou={isYou}
                canEdit={STAT_ENTRY_ENABLED && canEditRow(viewer, player.id)}
                targets={targets}
                maxima={maxima}
                activeCell={activeCell}
                tooltip={tooltip}
              />
            ))}
          </tbody>
        </table>
      </div>
      <GridTooltip handle={tooltip} />
    </>
  );
}

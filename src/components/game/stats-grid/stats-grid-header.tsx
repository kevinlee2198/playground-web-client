"use client";

import { TooltipTrigger } from "@/components/ui/tooltip";
import type { SortDirection, StatSort } from "@/lib/stats/sort";
import { cn } from "@/lib/utils";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { useTranslations } from "next-intl";
import { type ActiveCellStore, useTabIndex } from "./active-cell";
import { type GridColumn, HEADER_ROW, PLAYER_COLUMN } from "./grid-layout";
import type { GridTooltipHandle } from "./grid-tooltip";
import { CELL, NUMBER_CELL, PINNED_CELL } from "./stats-grid-cell";

export type NamedColumn<T> = GridColumn<T> & { label: string; name: string };

const HEADER_CELL =
  "sticky top-0 bg-card font-medium text-foreground pointer-coarse:select-none scroll-mt-[calc(var(--grid-row-height)*-1)]";

const SORT_ICONS = { ascending: ArrowUp, descending: ArrowDown };

interface StatsGridHeaderProps<T> {
  columns: readonly NamedColumn<T>[];
  sort: StatSort<T> | null;
  onSort: (columnId: string) => void;
  activeCell: ActiveCellStore;
  tooltip: GridTooltipHandle;
}

export function StatsGridHeader<T>({
  columns,
  sort,
  onSort,
  activeCell,
  tooltip,
}: StatsGridHeaderProps<T>) {
  const t = useTranslations("game.stats");
  return (
    <thead>
      <tr>
        <th
          scope="col"
          role="columnheader"
          tabIndex={useTabIndex(activeCell, HEADER_ROW, PLAYER_COLUMN)}
          className={cn(CELL, PINNED_CELL, HEADER_CELL, "z-30")}
        >
          {t("player")}
        </th>
        {columns.map((column) => (
          <HeaderCell
            key={column.id}
            id={column.id}
            label={column.label}
            name={column.name}
            span={column.span}
            sortable={column.sortKey !== null}
            direction={column.sortKey === sort?.key ? sort?.direction : undefined}
            onSort={onSort}
            activeCell={activeCell}
            tooltip={tooltip}
          />
        ))}
      </tr>
    </thead>
  );
}

interface HeaderCellProps {
  id: string;
  label: string;
  name: string;
  span: 1 | 2;
  sortable: boolean;
  direction: SortDirection | undefined;
  onSort: (columnId: string) => void;
  activeCell: ActiveCellStore;
  tooltip: GridTooltipHandle;
}

function HeaderCell({
  id,
  label,
  name,
  span,
  sortable,
  direction,
  onSort,
  activeCell,
  tooltip,
}: HeaderCellProps) {
  const t = useTranslations("game.stats.grid");
  const tabIndex = useTabIndex(activeCell, HEADER_ROW, id);
  const SortIcon = direction ? SORT_ICONS[direction] : ArrowUpDown;

  return (
    <TooltipTrigger
      handle={tooltip}
      payload={{ text: name }}
      render={
        <th
          scope="col"
          role="columnheader"
          colSpan={span}
          aria-label={name}
          aria-sort={direction}
          tabIndex={sortable ? undefined : tabIndex}
          className={cn(CELL, NUMBER_CELL, HEADER_CELL, "z-20", sortable && "p-0")}
        />
      }
    >
      {sortable ? (
        <button
          type="button"
          tabIndex={tabIndex}
          aria-label={t("sortBy", { stat: name })}
          onClick={() => onSort(id)}
          className="flex h-[calc(var(--grid-row-height)-1px)] w-full cursor-pointer items-center justify-end gap-1 px-2 outline-none hover:text-primary"
        >
          <SortIcon aria-hidden="true" className="size-3 shrink-0" />
          {label}
        </button>
      ) : (
        label
      )}
    </TooltipTrigger>
  );
}

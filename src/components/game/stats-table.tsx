"use client";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader } from "@/components/ui/empty";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { UserAvatar } from "@/components/ui/user-avatar";
import {
  columnLabel,
  flagStat,
  numberStat,
  type NumberStatKey,
  type StatColumn,
  type StatsDefinition,
  statText,
} from "@/lib/stats/definition";
import type { StatsNode, UserStatsRow } from "@/lib/types/stats/base";
import { cn } from "@/lib/utils";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useMemo, useState } from "react";

const STICKY_FIRST_COL =
  "sticky left-0 z-10 bg-card group-hover/row:bg-muted/50 min-w-[140px]";

const MISSING = "-";

interface StatsTableProps<T extends StatsNode> {
  definition: StatsDefinition<T>;
  teamName: string;
  rows: UserStatsRow<T>[];
}

type SortDirection = "ascending" | "descending";

interface Sort<T> {
  key: NumberStatKey<T>;
  direction: SortDirection;
}

const SORT_ICONS = { ascending: ArrowUp, descending: ArrowDown };

function sortRows<T extends R, R>(rows: T[], sort: Sort<R> | null): T[] {
  if (sort === null) return rows;
  return rows.toSorted((a, b) => {
    const x = numberStat<R>(a, sort.key);
    const y = numberStat<R>(b, sort.key);
    if (x === null) return y === null ? 0 : 1;
    if (y === null) return -1;
    return sort.direction === "descending" ? y - x : x - y;
  });
}

function highlightedMaxima<T>(
  rows: T[],
  keys: NumberStatKey<T>[],
): Map<string, number> {
  const maxima = new Map<string, number>();
  if (rows.length < 2) return maxima;
  for (const key of keys) {
    for (const row of rows) {
      const value = numberStat(row, key);
      const max = maxima.get(key);
      if (value !== null && (max === undefined || value > max)) {
        maxima.set(key, value);
      }
    }
  }
  return maxima;
}

function isColumnBest<T>(
  row: T,
  key: NumberStatKey<T>,
  maxima: Map<string, number>,
): boolean {
  const value = numberStat(row, key);
  return value !== null && value === maxima.get(key);
}

function columnKey<T>(column: StatColumn<T>): string {
  return `${column.kind}:${columnLabel(column)}`;
}

export function StatsTable<T extends StatsNode>({
  definition,
  teamName,
  rows,
}: StatsTableProps<T>) {
  const t = useTranslations(definition.namespace);
  const statsT = useTranslations("game.stats");
  const commonT = useTranslations("common");
  const format = useFormatter();
  const [sort, setSort] = useState<Sort<T> | null>(
    definition.defaultSort === null
      ? null
      : { key: definition.defaultSort, direction: "descending" },
  );

  const sortedRows = useMemo(() => sortRows(rows, sort), [rows, sort]);

  const maxima = useMemo(
    () =>
      highlightedMaxima<T>(
        rows,
        definition.columns.flatMap((column) =>
          column.kind === "field" && column.highlight ? [column.key] : [],
        ),
      ),
    [rows, definition.columns],
  );

  function toggleSort(key: NumberStatKey<T>) {
    setSort((previous) => ({
      key,
      direction:
        previous?.key === key && previous.direction === "ascending"
          ? "descending"
          : "ascending",
    }));
  }

  function renderCell(column: StatColumn<T>, row: T) {
    if (column.kind === "flag") {
      const flag = flagStat(row, column.key);
      return (
        <span className="tabular-nums">
          {flag === true ? (
            <>
              <span aria-hidden="true">✓</span>
              <span className="sr-only">{commonT("yes")}</span>
            </>
          ) : (
            MISSING
          )}
        </span>
      );
    }
    const best =
      column.kind === "field" &&
      column.highlight === true &&
      isColumnBest(row, column.key, maxima);
    return (
      <span
        className={cn("tabular-nums", best && "text-primary font-semibold")}
      >
        {statText(column, row, format) ?? MISSING}
      </span>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{teamName}</CardTitle>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <Empty className="border-none">
            <EmptyHeader>
              <EmptyDescription>{statsT("noStats")}</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead scope="col" className={STICKY_FIRST_COL}>
                    {statsT("user")}
                  </TableHead>
                  {definition.columns.map((column) => {
                    const label = t(columnLabel(column));
                    if (column.kind !== "field" || column.highlight !== true) {
                      return (
                        <TableHead key={columnKey(column)} scope="col">
                          {label}
                        </TableHead>
                      );
                    }
                    const direction =
                      sort?.key === column.key ? sort.direction : undefined;
                    const SortIcon = direction
                      ? SORT_ICONS[direction]
                      : ArrowUpDown;
                    return (
                      <TableHead
                        key={columnKey(column)}
                        scope="col"
                        aria-sort={direction}
                        className="pointer-coarse:h-12"
                      >
                        <Button
                          variant="ghost"
                          onClick={() => toggleSort(column.key)}
                          className="relative h-8 px-2 after:absolute after:-inset-x-1 after:-inset-y-1 pointer-coarse:after:-inset-y-2"
                        >
                          {label}
                          <SortIcon className="ml-1 h-3 w-3" />
                        </Button>
                      </TableHead>
                    );
                  })}
                </TableRow>
              </TableHeader>
              <TableBody>
                {sortedRows.map((row) => (
                  <TableRow key={row.id} className="group/row">
                    <TableHead
                      scope="row"
                      className={cn("h-auto p-2 font-normal", STICKY_FIRST_COL)}
                    >
                      <div className="flex items-center gap-2">
                        <UserAvatar user={row.user} size="sm" loading="lazy" />
                        <span className="truncate">{row.user.displayName}</span>
                      </div>
                    </TableHead>
                    {definition.columns.map((column) => (
                      <TableCell key={columnKey(column)}>
                        {renderCell(column, row)}
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

"use client";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader } from "@/components/ui/empty";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { toast } from "@/components/ui/toast";
import { UserAvatar } from "@/components/ui/user-avatar";
import { GameStatus } from "@/lib/constants";
import {
  columnLabel,
  statText,
  type StatColumn,
  type StatsDefinition,
  type StatsRow,
} from "@/lib/stats/definition";
import type { UserRef } from "@/lib/types/game";
import type { SaveStatsInput } from "@/lib/types/stats/base";
import { cn } from "@/lib/utils";
import { ArrowDown, ArrowUp, ArrowUpDown, Pencil } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { type ComponentType, useMemo, useState, useTransition } from "react";

const STICKY_FIRST_COL =
  "sticky left-0 z-10 bg-card group-hover/row:bg-muted/50 min-w-[140px]";

const MISSING = "-";

export interface StatsEditFormProps<T> {
  gameId: number;
  initialData: T;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

interface StatsSaveResult {
  success: boolean;
  message?: string;
}

export interface StatsCategory<T, N extends string, F extends string> {
  definition: StatsDefinition<T, N, F>;
  save: (input: SaveStatsInput) => Promise<StatsSaveResult>;
  EditForm: ComponentType<StatsEditFormProps<T>>;
}

interface StatsTableProps<T, N extends string, F extends string> {
  category: StatsCategory<T, N, F>;
  gameId: number;
  teamName: string;
  stats: { node: T }[];
  gameStatus: GameStatus;
  availableUsers: UserRef[];
  canEnterStats: boolean;
  canEnterOwnStats: boolean;
  currentUserId: number | null;
}

type SortDirection = "ascending" | "descending";

interface Sort<N extends string> {
  key: N;
  direction: SortDirection;
}

const SORT_ICONS = { ascending: ArrowUp, descending: ArrowDown };

function sortRows<N extends string, T extends Record<N, number | null>>(
  rows: T[],
  sort: Sort<N> | null,
): T[] {
  if (sort === null) return rows;
  return rows.toSorted((a, b) => {
    const x: number | null = a[sort.key];
    const y: number | null = b[sort.key];
    if (x === null) return y === null ? 0 : 1;
    if (y === null) return -1;
    return sort.direction === "descending" ? y - x : x - y;
  });
}

function highlightedMaxima<N extends string, T extends Record<N, number | null>>(
  rows: T[],
  keys: N[],
): Map<N, number> {
  const maxima = new Map<N, number>();
  if (rows.length < 2) return maxima;
  for (const key of keys) {
    for (const row of rows) {
      const value: number | null = row[key];
      const max = maxima.get(key);
      if (value !== null && (max === undefined || value > max)) {
        maxima.set(key, value);
      }
    }
  }
  return maxima;
}

function isColumnBest<N extends string, T extends Record<N, number | null>>(
  row: T,
  key: N,
  maxima: Map<N, number>,
): boolean {
  const value: number | null = row[key];
  return value !== null && value === maxima.get(key);
}

function columnKey<T, N extends string, F extends string>(
  column: StatColumn<T, N, F>,
): string {
  return `${column.kind}:${columnLabel(column)}`;
}

export function StatsTable<
  T extends StatsRow<N, F>,
  N extends string,
  F extends string,
>({
  category: { definition, save, EditForm },
  gameId,
  teamName,
  stats,
  gameStatus,
  availableUsers,
  canEnterStats,
  canEnterOwnStats,
  currentUserId,
}: StatsTableProps<T, N, F>) {
  const t = useTranslations(definition.namespace);
  const statsT = useTranslations("game.stats");
  const commonT = useTranslations("common");
  const format = useFormatter();
  const [sort, setSort] = useState<Sort<N> | null>(
    definition.defaultSort === null
      ? null
      : { key: definition.defaultSort, direction: "descending" },
  );
  const [editingStats, setEditingStats] = useState<T | null>(null);
  const [selectedUserId, setSelectedUserId] = useState<string>("");
  const [isPending, startTransition] = useTransition();

  const editableStatus =
    gameStatus === GameStatus.IN_PROGRESS || gameStatus === GameStatus.COMPLETE;
  const canEdit = editableStatus && (canEnterStats || canEnterOwnStats);

  const usersWithoutStats = useMemo(() => {
    const existingUserIds = new Set(stats.map((edge) => edge.node.user.id));
    return availableUsers.filter(
      (user) =>
        !existingUserIds.has(user.id) &&
        (canEnterStats || user.id === currentUserId),
    );
  }, [stats, availableUsers, canEnterStats, currentUserId]);

  const rows = useMemo(
    () => sortRows(stats.map((edge) => edge.node), sort),
    [stats, sort],
  );

  const maxima = useMemo(
    () =>
      highlightedMaxima(
        rows,
        definition.columns.flatMap((column) =>
          column.kind === "field" && column.highlight ? [column.key] : [],
        ),
      ),
    [rows, definition.columns],
  );

  function handleAddStats() {
    if (!selectedUserId) return;
    startTransition(async () => {
      const result = await save({ userId: Number(selectedUserId), gameId });
      if (result.success) {
        toast.add({ title: statsT("statsAddedForUser"), type: "success" });
        setSelectedUserId("");
      } else {
        toast.add({
          title: result.message ?? statsT("statsErrorForUser"),
          type: "error",
        });
      }
    });
  }

  function toggleSort(key: N) {
    setSort((previous) => ({
      key,
      direction:
        previous?.key === key && previous.direction === "ascending"
          ? "descending"
          : "ascending",
    }));
  }

  function renderCell(column: StatColumn<T, N, F>, row: T) {
    if (column.kind === "flag") {
      const flag: boolean | null = row[column.key];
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

  const addStatsControls = canEdit && usersWithoutStats.length > 0 && (
    <div className="flex items-center gap-2">
      <Select
        value={selectedUserId || null}
        onValueChange={(value) => setSelectedUserId(value ?? "")}
        items={usersWithoutStats.map((user) => ({
          value: String(user.id),
          label: user.displayName,
        }))}
      >
        <SelectTrigger className="w-[200px]">
          <SelectValue placeholder={statsT("selectUser")} />
        </SelectTrigger>
        <SelectContent>
          {usersWithoutStats.map((user) => (
            <SelectItem key={user.id} value={String(user.id)}>
              {user.displayName}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Button
        size="sm"
        onClick={handleAddStats}
        disabled={!selectedUserId || isPending}
      >
        {statsT("addStatsForUser")}
      </Button>
    </div>
  );

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle>{teamName}</CardTitle>
        {addStatsControls}
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <Empty className="border-none">
            <EmptyHeader>
              <EmptyDescription>{statsT("noStats")}</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <>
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
                    {canEdit ? (
                      <TableHead scope="col">
                        <span className="sr-only">{commonT("actions")}</span>
                      </TableHead>
                    ) : null}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((row) => (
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
                      {canEdit ? (
                        <TableCell>
                          {canEnterStats || row.user.id === currentUserId ? (
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => setEditingStats(row)}
                              aria-label={statsT("editStatsFor", {
                                name: row.user.displayName,
                              })}
                              className="relative after:absolute after:-inset-1.5"
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                          ) : null}
                        </TableCell>
                      ) : null}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            {editingStats && (
              <EditForm
                gameId={gameId}
                initialData={editingStats}
                open={true}
                onOpenChange={(open) => !open && setEditingStats(null)}
              />
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

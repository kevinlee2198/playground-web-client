"use client";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { LoadingStatus } from "@/components/ui/loading-status";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { GameSortField, SortDirection } from "@/graphql/enums.generated";
import type { ChangeParams } from "@/hooks/use-latest-params";
import type { GameSortParams } from "@/lib/types/game";
import { ArrowDown, ArrowUp } from "lucide-react";
import { useTranslations } from "next-intl";

interface GameListSortProps {
  currentSort: GameSortParams;
  myGames: boolean;
  myGamesFilter?: string;
  hasLocation?: boolean;
  changeParams: ChangeParams;
  isLoading: boolean;
}

export function GameListSort({
  currentSort,
  myGames,
  myGamesFilter,
  hasLocation = false,
  changeParams,
  isLoading,
}: GameListSortProps) {
  const t = useTranslations();

  const sortOptions = Object.values(GameSortField).map((field) => ({
    value: field,
    label: t(`game.sort.field.${field}`),
  }));

  const toggleMyGames = (value: string) =>
    changeParams(value === "my" ? { myGames: "true" } : { myGames: null, myGamesFilter: null });

  return (
    <div className="mb-6 space-y-4">
      <Tabs value={myGames ? "my" : "all"} onValueChange={toggleMyGames}>
        <TabsList className="grid w-full max-w-md grid-cols-2">
          <TabsTrigger value="all">{t("game.allGames")}</TabsTrigger>
          <TabsTrigger value="my">{t("game.myGames")}</TabsTrigger>
        </TabsList>
      </Tabs>

      {myGames && (
        <div className="flex flex-wrap gap-2">
          {(["all", "managing", "invited"] as const).map((filter) => (
            <Button
              key={filter}
              variant={(!myGamesFilter && filter === "all") || myGamesFilter === filter ? "default" : "outline"}
              size="sm"
              onClick={() => changeParams({ myGamesFilter: filter === "all" ? null : filter })}
            >
              {t(`game.myGamesFilter.${filter}`)}
            </Button>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-end gap-4">
        <div className="flex-1 min-w-[200px] space-y-2">
          <div className="flex h-4 items-center gap-2">
            <Label>{t("game.sort.title")}</Label>
            <LoadingStatus loading={isLoading} label={t("common.pending.loading")} />
          </div>
          <Select
            value={currentSort.field}
            onValueChange={(sortField) => changeParams({ sortField })}
            items={sortOptions}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {sortOptions
                .filter(({ value }) => hasLocation || value !== GameSortField.DISTANCE)
                .map(({ value, label }) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
        </div>

        <Button
          variant="outline"
          size="icon"
          onClick={() =>
            changeParams({
              sortDir:
                currentSort.direction === SortDirection.ASC
                  ? SortDirection.DESC
                  : SortDirection.ASC,
            })
          }
          title={t(`game.sort.direction.${currentSort.direction}`)}
        >
          {currentSort.direction === "ASC" ? (
            <ArrowUp className="h-4 w-4" />
          ) : (
            <ArrowDown className="h-4 w-4" />
          )}
        </Button>
      </div>
    </div>
  );
}

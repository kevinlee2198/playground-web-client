"use client";

import { type GameListSearch, GameListSortFields } from "@/features/find-games/game-list-search";
import { ChoiceLoading } from "@/components/playground/choice-loading";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SortDirection } from "@/graphql/enums.generated";
import { useLatestParams } from "@/hooks/use-latest-params";
import { ArrowDown, ArrowUp } from "lucide-react";
import { useTranslations } from "next-intl";

interface GameListSortProps {
  currentSort: GameListSearch["sort"];
  myGames: boolean;
  myGamesFilter?: string;
}

export function GameListSort({
  currentSort,
  myGames,
  myGamesFilter,
}: GameListSortProps) {
  const t = useTranslations();
  const { changeParams } = useLatestParams();

  const sortOptions = GameListSortFields.map((field) => ({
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
          {(["all", "managing", "notAnswered", "scoreWaits"] as const).map((filter) => {
            const isChosen = (myGamesFilter || "all") === filter;
            return (
              <Button
                key={filter}
                variant={isChosen ? "default" : "outline"}
                size="sm"
                aria-pressed={isChosen}
                onClick={() => changeParams({ myGamesFilter: filter === "all" ? null : filter })}
              >
                {filter === "all" ? t("common.labels.all") : t(`game.myGamesFilter.${filter}`)}
              </Button>
            );
          })}
        </div>
      )}

      <div className="flex flex-wrap items-end gap-4">
        <div className="flex-1 min-w-[200px] space-y-2">
          <div className="flex h-4 items-center gap-2">
            <Label htmlFor="sort-field">{t("game.sort.title")}</Label>
            <ChoiceLoading />
          </div>
          <Select
            value={currentSort.field}
            onValueChange={(sortField) => {
              if (sortField !== currentSort.field) changeParams({ sortField });
            }}
            items={sortOptions}
          >
            <SelectTrigger id="sort-field">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {sortOptions.map(({ value, label }) => (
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
          title={t(`game.sort.direction.${currentSort.field}.${currentSort.direction}`)}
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

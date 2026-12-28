"use client";

import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Label } from "@/components/ui/label";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SportType } from "@/graphql/enums.generated";
import type { GameFilterInput } from "@/graphql/inputs.generated";
import { useFormatForViewer } from "@/hooks/use-format-for-viewer";
import { useLatestParams } from "@/hooks/use-latest-params";
import { StatusChoices, type StatusChoice } from "@/lib/constants";
import { focusHeading } from "@/lib/focus-heading";
import { cn } from "@/lib/utils";
import { CalendarIcon, X } from "lucide-react";
import { useTranslations } from "next-intl";

export const FILTERS_HEADING_ID = "game-filters-heading";

interface GameListFiltersProps {
  currentFilters: GameFilterInput;
  statusChoice: StatusChoice | null;
}

function endOfDay(day: Date) {
  const end = new Date(day);
  end.setHours(23, 59, 59, 999);
  return end;
}

export function GameListFilters({ currentFilters, statusChoice }: GameListFiltersProps) {
  const t = useTranslations();
  const { changeParams } = useLatestParams();
  const formatForViewer = useFormatForViewer();

  const clearFilters = () => {
    focusHeading(FILTERS_HEADING_ID);
    changeParams({
      sportType: null,
      gameStatus: null,
      startAfter: null,
      startBefore: null,
      invitedToMe: null,
      myGamesFilter: null,
    });
  };

  const hasActiveFilters =
    currentFilters.startAfter ||
    currentFilters.startBefore ||
    currentFilters.sportType ||
    statusChoice;

  const parseDate = (dateString: string | null | undefined) => {
    if (!dateString) return undefined;
    try {
      return new Date(dateString);
    } catch {
      return undefined;
    }
  };

  const startAfterDate = parseDate(currentFilters.startAfter);
  const startBeforeDate = parseDate(currentFilters.startBefore);

  return (
    <div className="rounded-lg border bg-card p-4 space-y-4">
      <div className="flex min-h-8 items-center justify-between">
        <h3 id={FILTERS_HEADING_ID} className="font-semibold">{t("game.filters.title")}</h3>
        {hasActiveFilters && (
          <Button
            variant="ghost"
            size="sm"
            onClick={clearFilters}
            className="h-8 px-2"
          >
            <X className="mr-1 h-4 w-4" />
            {t("game.filters.clearFilters")}
          </Button>
        )}
      </div>

      <div className="space-y-2">
        <Label htmlFor="sport-filter">{t("game.filters.sportType")}</Label>
        <Select
          value={currentFilters.sportType ?? null}
          onValueChange={(sportType) => changeParams({ sportType })}
          items={Object.values(SportType).map((sport) => ({
            value: sport,
            label: t(`sports.${sport}`),
          }))}
        >
          <SelectTrigger id="sport-filter">
            <SelectValue placeholder={t("game.filters.allSports")} />
          </SelectTrigger>
          <SelectContent>
            {Object.values(SportType).map((sport) => (
              <SelectItem key={sport} value={sport}>
                {t(`sports.${sport}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-2">
        <Label htmlFor="status-filter">{t("game.filters.gameStatus")}</Label>
        <Select
          value={statusChoice}
          onValueChange={(gameStatus) => changeParams({ gameStatus })}
          items={StatusChoices.map((status) => ({
            value: status,
            label: t(`game.status.${status}`),
          }))}
        >
          <SelectTrigger id="status-filter">
            <SelectValue placeholder={t("game.filters.allStatuses")} />
          </SelectTrigger>
          <SelectContent>
            {StatusChoices.map((status) => (
              <SelectItem key={status} value={status}>
                {t(`game.status.${status}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-2">
        <Label>{t("game.filters.startDateRange")}</Label>

        <div className="space-y-1">
          <Label id="start-after-label" htmlFor="start-after" className="text-xs text-muted-foreground">
            {t("game.filters.from")}
          </Label>
          <Popover>
            <PopoverTrigger
              render={
                <Button
                  id="start-after"
                  aria-labelledby="start-after-label start-after-value"
                  variant="outline"
                  className={cn(
                    "w-full justify-start text-left font-normal",
                    !startAfterDate && "text-muted-foreground",
                  )}
                >
                  <CalendarIcon className="mr-2 h-4 w-4" />
                  <span id="start-after-value">
                    {startAfterDate
                      ? formatForViewer(startAfterDate, { dateStyle: "long" })
                      : t("game.form.selectDate")}
                  </span>
                </Button>
              }
            ></PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="start">
              <Calendar
                mode="single"
                selected={startAfterDate}
                defaultMonth={startAfterDate}
                onSelect={(date) =>
                  changeParams({ startAfter: date?.toISOString() ?? null })
                }
                autoFocus
              />
            </PopoverContent>
          </Popover>
        </div>

        <div className="space-y-1">
          <Label id="start-before-label" htmlFor="start-before" className="text-xs text-muted-foreground">
            {t("game.filters.to")}
          </Label>
          <Popover>
            <PopoverTrigger
              render={
                <Button
                  id="start-before"
                  aria-labelledby="start-before-label start-before-value"
                  variant="outline"
                  className={cn(
                    "w-full justify-start text-left font-normal",
                    !startBeforeDate && "text-muted-foreground",
                  )}
                >
                  <CalendarIcon className="mr-2 h-4 w-4" />
                  <span id="start-before-value">
                    {startBeforeDate
                      ? formatForViewer(startBeforeDate, { dateStyle: "long" })
                      : t("game.form.selectDate")}
                  </span>
                </Button>
              }
            ></PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="start">
              <Calendar
                mode="single"
                selected={startBeforeDate}
                defaultMonth={startBeforeDate}
                onSelect={(date) =>
                  changeParams({ startBefore: date ? endOfDay(date).toISOString() : null })
                }
                autoFocus
              />
            </PopoverContent>
          </Popover>
        </div>
      </div>
    </div>
  );
}

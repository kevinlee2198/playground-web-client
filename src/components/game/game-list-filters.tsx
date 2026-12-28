"use client";

import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Label } from "@/components/ui/label";
import { LoadingStatus } from "@/components/ui/loading-status";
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
import { useOpenList } from "@/hooks/use-open-list";
import { StatusChoices, type StatusChoice } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { CalendarIcon, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";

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
  const formatForViewer = useFormatForViewer();
  const searchParams = useSearchParams();
  const [isSlow, openList] = useOpenList();

  const updateFilter = (key: string, value: string | undefined) => {
    const params = new URLSearchParams(searchParams.toString());

    if (value) {
      params.set(key, value);
    } else {
      params.delete(key);
    }

    openList(params);
  };

  const clearFilters = () => {
    const params = new URLSearchParams(searchParams.toString());

    const sortField = params.get("sortField");
    const sortDir = params.get("sortDir");
    const myGames = params.get("myGames");

    const newParams = new URLSearchParams();
    if (sortField) newParams.set("sortField", sortField);
    if (sortDir) newParams.set("sortDir", sortDir);
    if (myGames) newParams.set("myGames", myGames);

    openList(newParams);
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
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <h3 className="font-semibold">{t("game.filters.title")}</h3>
          <LoadingStatus loading={isSlow} label={t("common.pending.loading")} />
        </div>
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
        <Label>{t("game.filters.sportType")}</Label>
        <Select
          value={currentFilters.sportType ?? null}
          onValueChange={(value) =>
            updateFilter("sportType", value || undefined)
          }
          items={Object.values(SportType).map((sport) => ({
            value: sport,
            label: t(`sports.${sport}`),
          }))}
        >
          <SelectTrigger>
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
        <Label>{t("game.filters.gameStatus")}</Label>
        <Select
          value={statusChoice}
          onValueChange={(value) =>
            updateFilter("gameStatus", value || undefined)
          }
          items={StatusChoices.map((status) => ({
            value: status,
            label: t(`game.status.${status}`),
          }))}
        >
          <SelectTrigger>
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
          <Label className="text-xs text-muted-foreground">
            {t("game.filters.from")}
          </Label>
          <Popover>
            <PopoverTrigger
              render={
                <Button
                  variant="outline"
                  className={cn(
                    "w-full justify-start text-left font-normal",
                    !startAfterDate && "text-muted-foreground",
                  )}
                >
                  <CalendarIcon className="mr-2 h-4 w-4" />
                  {startAfterDate
                    ? formatForViewer(startAfterDate, { dateStyle: "long" })
                    : t("game.form.selectDate")}
                </Button>
              }
            ></PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="start">
              <Calendar
                mode="single"
                selected={startAfterDate}
                defaultMonth={startAfterDate}
                onSelect={(date) =>
                  updateFilter("startAfter", date?.toISOString() || undefined)
                }
                autoFocus
              />
            </PopoverContent>
          </Popover>
        </div>

        <div className="space-y-1">
          <Label className="text-xs text-muted-foreground">
            {t("game.filters.to")}
          </Label>
          <Popover>
            <PopoverTrigger
              render={
                <Button
                  variant="outline"
                  className={cn(
                    "w-full justify-start text-left font-normal",
                    !startBeforeDate && "text-muted-foreground",
                  )}
                >
                  <CalendarIcon className="mr-2 h-4 w-4" />
                  {startBeforeDate
                    ? formatForViewer(startBeforeDate, { dateStyle: "long" })
                    : t("game.form.selectDate")}
                </Button>
              }
            ></PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="start">
              <Calendar
                mode="single"
                selected={startBeforeDate}
                defaultMonth={startBeforeDate}
                onSelect={(date) =>
                  updateFilter("startBefore", date && endOfDay(date).toISOString())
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

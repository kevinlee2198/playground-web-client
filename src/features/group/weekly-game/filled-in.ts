import { rulesOf } from "@/features/game/game-rules";
import { getFormatFromMetadata } from "@/lib/constants";
import { firstDayAfter } from "./first-day-after";
import type { WeeklyGameValues } from "./weekly-game-form";
import type { WeeklyGameDetailsFragment } from "./weekly-game-pages.generated";

export function filledInFrom(
  weeklyGame: WeeklyGameDetailsFragment,
  oldLastDay: string,
): WeeklyGameValues {
  const { gameDefaults } = weeklyGame;
  const firstDay = firstDayAfter(oldLastDay, weeklyGame);
  return {
    hasOtherDays: false,
    oldLastDay,
    name: weeklyGame.name ?? "",
    sportType: weeklyGame.sportType,
    format: getFormatFromMetadata(gameDefaults) ?? undefined,
    rules: rulesOf(gameDefaults),
    days: weeklyGame.days,
    everyWeeks: weeklyGame.everyWeeks,
    firstDay,
    hasLastDay: false,
    lastDay: firstDay,
    startTime: weeklyGame.startTime,
    durationMinutes: weeklyGame.durationMinutes,
    places: weeklyGame.places ?? undefined,
    place: weeklyGame.place,
    court: weeklyGame.court ?? "",
  };
}

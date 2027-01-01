import { sportInput } from "@/features/game-page/form/sport-input";
import type { CreateGameSeriesInput } from "@/graphql/inputs.generated";
import { placeInputOf } from "@/lib/place";
import type { WeeklyGameValues } from "./weekly-game-form";

export function newWeeklyGameInput(
  values: WeeklyGameValues,
): Omit<CreateGameSeriesInput, "requestId" | "groupId" | "replaces"> {
  return {
    name: values.name.trim() || undefined,
    everyWeeks: values.everyWeeks,
    days: values.days,
    firstDay: values.firstDay,
    lastDay: values.hasLastDay ? values.lastDay : undefined,
    startTime: values.startTime,
    durationMinutes: values.durationMinutes!,
    places: values.places,
    place: values.place ? placeInputOf(values.place) : undefined,
    court: values.court || undefined,
    gameDefaults: sportInput(values.sportType!, values.format, values.rules),
  };
}

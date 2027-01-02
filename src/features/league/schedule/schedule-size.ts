import { namesIn } from "../typed-names";
import type { ScheduleValues } from "./schedule-form";

export function distinctTimes(times: string[]): string[] {
  return [...new Set(times.filter(Boolean))];
}

export function distinctCourts(typed: string): string[] {
  const names = namesIn(typed);
  const keys = names.map((name) => name.toLowerCase());
  return names.filter((_, index) => keys.indexOf(keys[index]) === index);
}

export function scheduleSize(
  teamCount: number,
  { startTimes, courts }: Pick<ScheduleValues, "startTimes" | "courts">,
) {
  return {
    games: Math.floor(teamCount / 2),
    slots: distinctTimes(startTimes).length * Math.max(distinctCourts(courts).length, 1),
  };
}

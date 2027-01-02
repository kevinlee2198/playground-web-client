import { firstDouble, namesIn } from "../typed-names";
import type { ScheduleValues } from "./schedule-form";

export function distinctTimes(times: string[]): string[] {
  return [...new Set(times.filter(Boolean))];
}

export function distinctCourts(typed: string): string[] {
  const names = namesIn(typed);
  return names.filter((name, index) => firstDouble([name], names.slice(0, index)) === null);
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

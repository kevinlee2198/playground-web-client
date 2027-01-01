import type { OpenedWeeklyGameFragment } from "./weekly-game-pages.generated";

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_MS = 7 * DAY_MS;

function mondayOf(day: number) {
  const daysSinceMonday = (new Date(day).getUTCDay() + 6) % 7;
  return day - daysSinceMonday * DAY_MS;
}

export function firstDayAfter(
  lastDay: string,
  old: Pick<OpenedWeeklyGameFragment, "firstDay" | "everyWeeks">,
  everyWeeks = old.everyWeeks,
): string {
  if (lastDay < old.firstDay) return old.firstDay;

  const next = Date.parse(lastDay) + DAY_MS;
  const monday = mondayOf(next);
  const weeksSince = (monday - mondayOf(Date.parse(old.firstDay))) / WEEK_MS;
  const keepsRhythm = everyWeeks === old.everyWeeks;
  const weeksPast = keepsRhythm ? weeksSince % everyWeeks : 0;
  const firstDay = weeksPast === 0 ? next : monday + (everyWeeks - weeksPast) * WEEK_MS;
  return new Date(firstDay).toISOString().slice(0, 10);
}

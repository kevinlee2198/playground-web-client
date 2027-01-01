const YEARS_AHEAD = 2;

export function daysFrom(firstDay: string, lastDay: string | null = null) {
  const earliest = new Date(`${firstDay}T12:00`);
  const latest = new Date(`${lastDay ?? firstDay}T12:00`);
  if (!lastDay) latest.setFullYear(latest.getFullYear() + YEARS_AHEAD);
  return { earliest, latest };
}

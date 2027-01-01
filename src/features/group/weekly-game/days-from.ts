const YEARS_AHEAD = 2;

export function daysFrom(day: string, lastDay: string | null = null) {
  const earliest = new Date(`${day}T12:00`);
  if (lastDay) return { earliest, latest: new Date(`${lastDay}T12:00`) };

  const latest = new Date(earliest);
  latest.setFullYear(earliest.getFullYear() + YEARS_AHEAD);
  return { earliest, latest };
}

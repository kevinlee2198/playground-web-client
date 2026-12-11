import type { createFormatter, DateTimeFormatOptions } from "next-intl";

export type GameDateFormatter = ReturnType<typeof createFormatter>;
export type GameDateStyle = "card" | "hero" | "short" | "notification";
export interface GameDateSource {
  startDate: string;
  startDay: string | null;
}

const DATE_ONLY_OPTIONS: Record<GameDateStyle, DateTimeFormatOptions> = {
  card: { year: "numeric", month: "short", day: "numeric" },
  hero: { weekday: "long", year: "numeric", month: "short", day: "numeric" },
  short: { month: "short", day: "numeric" },
  notification: { month: "short", day: "numeric" },
};

const TIMED_OPTIONS: Record<Exclude<GameDateStyle, "short">, DateTimeFormatOptions> = {
  card: { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" },
  hero: {
    weekday: "long",
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  },
  notification: { month: "short", day: "numeric" },
};

export function calendarDayToDate(day: string): Date {
  return new Date(`${day}T00:00:00.000Z`);
}

export function isDateOnly(
  game: Pick<GameDateSource, "startDay">,
): game is { startDay: string } {
  return game.startDay != null;
}

export function formatGameDate(
  format: GameDateFormatter,
  game: GameDateSource,
  style: GameDateStyle,
): string {
  if (isDateOnly(game)) {
    return format.dateTime(calendarDayToDate(game.startDay), {
      ...DATE_ONLY_OPTIONS[style],
      timeZone: "UTC",
    });
  }
  const date = new Date(game.startDate);
  if (style === "short") {
    return `${format.dateTime(date, { month: "short", day: "numeric" })} · ${format.dateTime(date, { hour: "2-digit", minute: "2-digit" })}`;
  }
  return format.dateTime(date, TIMED_OPTIONS[style]);
}

export function gameDateTimeAttr(game: GameDateSource): string {
  return isDateOnly(game) ? game.startDay : game.startDate;
}

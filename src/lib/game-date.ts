import type { createFormatter, DateTimeFormatOptions } from "next-intl";

export type GameDateFormatter = ReturnType<typeof createFormatter>;
export type GameDateStyle = "card" | "hero" | "short" | "notification" | "day" | "clock";
export interface GameDateSource {
  startDate: string;
  localStart: string;
  startDay: string | null;
  timeZone: string;
}

const DAY_OPTIONS: Record<GameDateStyle, DateTimeFormatOptions> = {
  card: { year: "numeric", month: "short", day: "numeric" },
  hero: { weekday: "long", year: "numeric", month: "short", day: "numeric" },
  short: { month: "short", day: "numeric" },
  notification: { year: "numeric", month: "short", day: "numeric" },
  day: { weekday: "long", year: "numeric", month: "short", day: "numeric" },
  clock: { month: "short", day: "numeric" },
};

const CLOCK_OPTIONS: DateTimeFormatOptions = { hour: "numeric", minute: "2-digit" };

export function isDateOnly(
  game: Pick<GameDateSource, "startDay">,
): game is { startDay: string } {
  return game.startDay != null;
}

function formatAsWritten(
  format: GameDateFormatter,
  local: string,
  options: DateTimeFormatOptions,
): string {
  return format.dateTime(new Date(`${local}Z`), { ...options, timeZone: "UTC" });
}

function zoneName({ startDate, timeZone }: GameDateSource): string {
  try {
    return new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "short" })
      .formatToParts(new Date(startDate))
      .find(({ type }) => type === "timeZoneName")!.value;
  } catch {
    return timeZone;
  }
}

export function formatGameDate(
  format: GameDateFormatter,
  game: GameDateSource,
  style: GameDateStyle,
): string {
  if (isDateOnly(game)) {
    return formatAsWritten(format, `${game.startDay}T00:00`, DAY_OPTIONS[style]);
  }
  const print = (options: DateTimeFormatOptions) =>
    formatAsWritten(format, game.localStart, options);
  switch (style) {
    case "card":
      return print({ ...DAY_OPTIONS.card, ...CLOCK_OPTIONS });
    case "hero":
      return `${print({ ...DAY_OPTIONS.hero, ...CLOCK_OPTIONS })} ${zoneName(game)}`;
    case "short":
      return `${print(DAY_OPTIONS.short)} · ${print(CLOCK_OPTIONS)}`;
    case "notification":
      return print(DAY_OPTIONS.notification);
    case "day":
      return print(DAY_OPTIONS.day);
    case "clock":
      return print(CLOCK_OPTIONS);
  }
}

export function formatViewerTime(
  format: GameDateFormatter,
  game: GameDateSource,
  viewerTimeZone: string,
): string | null {
  if (isDateOnly(game)) return null;
  const viewerStart = localDateTimeIn(new Date(game.startDate), viewerTimeZone);
  if (game.localStart.startsWith(viewerStart)) return null;
  const isSameDay = game.localStart.slice(0, 10) === viewerStart.slice(0, 10);
  return formatAsWritten(
    format,
    viewerStart,
    isSameDay ? CLOCK_OPTIONS : { ...DAY_OPTIONS.short, ...CLOCK_OPTIONS },
  );
}

export function localDateTimeIn(moment: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(moment);
  const { year, month, day, hour, minute } = Object.fromEntries(
    parts.map(({ type, value }) => [type, value]),
  );
  return `${year}-${month}-${day}T${hour}:${minute}`;
}

export function formatLocalDateTime(format: GameDateFormatter, local: string): string {
  return formatAsWritten(format, local, {
    year: "numeric",
    month: "long",
    day: "numeric",
    ...CLOCK_OPTIONS,
  });
}

export function gameDateTimeAttr(game: GameDateSource): string {
  return isDateOnly(game) ? game.startDay : game.startDate;
}

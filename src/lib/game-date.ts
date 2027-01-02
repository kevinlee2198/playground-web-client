import type { createFormatter, DateTimeFormatOptions } from "next-intl";

export type GameDateFormatter = ReturnType<typeof createFormatter>;
export type GameDateStyle = "card" | "hero" | "line" | "short" | "notification" | "day" | "clock";
export interface GamePlan {
  startDate: string;
  localStart: string;
  startDay: string | null;
  timeZone: string;
}
export interface GameDateSource extends GamePlan {
  startedAt?: string | null;
}

const DAY_OPTIONS: Record<GameDateStyle, DateTimeFormatOptions> = {
  card: { year: "numeric", month: "short", day: "numeric" },
  hero: { weekday: "long", year: "numeric", month: "short", day: "numeric" },
  line: { weekday: "short", month: "short", day: "numeric" },
  short: { month: "short", day: "numeric" },
  notification: { year: "numeric", month: "short", day: "numeric" },
  day: { weekday: "long", year: "numeric", month: "short", day: "numeric" },
  clock: { month: "short", day: "numeric" },
};

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

const CLOCK_OPTIONS: DateTimeFormatOptions = { hour: "numeric", minute: "2-digit" };

export function isDateOnly(
  game: Partial<Pick<GameDateSource, "startDay">>,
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

type PlannedStart = Omit<GamePlan, "startDay">;

function localTimeAt(moment: Date, { startDate, localStart, timeZone }: PlannedStart): string {
  try {
    return localDateTimeIn(moment, timeZone);
  } catch {
    const sincePlan = moment.getTime() - Date.parse(startDate);
    return new Date(Date.parse(`${localStart}Z`) + sincePlan).toISOString().slice(0, 16);
  }
}

function startOf(game: GameDateSource) {
  const { startedAt, startDate, localStart } = game;
  if (!startedAt) return { moment: startDate, local: localStart };
  return { moment: startedAt, local: localTimeAt(new Date(startedAt), game) };
}

function zoneName(moment: string, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "short" })
      .formatToParts(new Date(moment))
      .find(({ type }) => type === "timeZoneName")!.value;
  } catch {
    return timeZone;
  }
}

export function lastDayStart(startDate: string): Date {
  return new Date(Date.parse(startDate) - ONE_DAY_MS);
}

export function formatDay(format: GameDateFormatter, day: string, style: GameDateStyle): string {
  return formatAsWritten(format, `${day}T00:00`, DAY_OPTIONS[style]);
}

export function formatGameDate(
  format: GameDateFormatter,
  game: GameDateSource,
  style: GameDateStyle,
): string {
  if (isDateOnly(game)) {
    return formatDay(format, game.startDay, style);
  }
  const { moment, local } = startOf(game);
  const print = (options: DateTimeFormatOptions) => formatAsWritten(format, local, options);
  switch (style) {
    case "card":
      return print({ ...DAY_OPTIONS.card, ...CLOCK_OPTIONS });
    case "hero":
      return `${print({ ...DAY_OPTIONS.hero, ...CLOCK_OPTIONS })} ${zoneName(moment, game.timeZone)}`;
    case "line":
    case "short":
      return `${print(DAY_OPTIONS[style])} · ${print(CLOCK_OPTIONS)}`;
    case "notification":
      return print(DAY_OPTIONS.notification);
    case "day":
      return print(DAY_OPTIONS.day);
    case "clock":
      return print(CLOCK_OPTIONS);
  }
}

export function isTomorrow(game: PlannedStart, now: Date): boolean {
  const tomorrow = new Date(`${localTimeAt(now, game)}Z`);
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  return tomorrow.toISOString().slice(0, 10) === game.localStart.slice(0, 10);
}

export function formatLastDayStart(format: GameDateFormatter, game: PlannedStart): string {
  const local = localTimeAt(lastDayStart(game.startDate), game);
  const print = (options: DateTimeFormatOptions) => formatAsWritten(format, local, options);
  return `${print({ weekday: "long", month: "short", day: "numeric" })}, ${print(CLOCK_OPTIONS)}`;
}

export function formatViewerTime(
  format: GameDateFormatter,
  game: GamePlan,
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

export function formatCalendarDay(format: GameDateFormatter, day: string): string {
  return formatAsWritten(format, `${day}T00:00`, {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

export function formatDayOfGame(
  format: GameDateFormatter,
  { localStart }: Pick<GamePlan, "localStart">,
): string {
  return formatAsWritten(format, localStart, { month: "long", day: "numeric" });
}

export function formatStartAtPlace(
  format: GameDateFormatter,
  localStart: string,
  style: "day" | "clock",
): string {
  return formatAsWritten(format, localStart, style === "day" ? DAY_OPTIONS.day : CLOCK_OPTIONS);
}

export function monthNames(format: GameDateFormatter): string[] {
  return Array.from({ length: 12 }, (_, index) =>
    formatAsWritten(format, `2000-${String(index + 1).padStart(2, "0")}-01T00:00`, {
      month: "long",
    }),
  );
}

export function gameDateTimeAttr(game: GameDateSource): string {
  return isDateOnly(game) ? game.startDay : startOf(game).moment;
}

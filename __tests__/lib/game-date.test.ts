import { createFormatter } from "next-intl";
import { describe, expect, it } from "vitest";
import {
  calendarDayToDate,
  formatGameDate,
  formatLocalDateTime,
  gameDateTimeAttr,
  isDateOnly,
  localDateTimeIn,
  type GameDateSource,
  type GameDateStyle,
} from "@/lib/game-date";

function formatAll(timeZone: string, game: GameDateSource): Record<GameDateStyle, string> {
  const format = createFormatter({ locale: "en", timeZone });
  const styles: GameDateStyle[] = ["card", "hero", "short", "notification"];
  return Object.fromEntries(
    styles.map((style) => [style, formatGameDate(format, game, style).replace(/\s+/g, " ")]),
  ) as Record<GameDateStyle, string>;
}

describe("game-date", () => {
  it("calendarDayToDate is midnight UTC of that day", () => {
    expect(calendarDayToDate("2026-11-22").toISOString()).toBe("2026-11-22T00:00:00.000Z");
  });

  it("isDateOnly is true only with a startDay", () => {
    expect(isDateOnly({ startDay: "2026-11-22" })).toBe(true);
    expect(isDateOnly({ startDay: null })).toBe(false);
  });

  it("gameDateTimeAttr is the startDay for a date-only game and the instant for a timed one", () => {
    expect(gameDateTimeAttr({ startDate: "2026-11-21T11:00:00Z", startDay: "2026-11-22" })).toBe(
      "2026-11-22",
    );
    expect(gameDateTimeAttr({ startDate: "2026-11-23T00:30:00Z", startDay: null })).toBe(
      "2026-11-23T00:30:00Z",
    );
  });

  it("formats a date-only game as the same calendar day in every zone, without a time", () => {
    const game = { startDate: "2026-11-21T11:00:00Z", startDay: "2026-11-22" };
    for (const timeZone of ["Pacific/Kiritimati", "Pacific/Pago_Pago"]) {
      const formatted = formatAll(timeZone, game);
      expect(formatted).toEqual({
        card: "Nov 22, 2026",
        hero: "Sunday, Nov 22, 2026",
        short: "Nov 22",
        notification: "Nov 22, 2026",
      });
      for (const text of Object.values(formatted)) {
        expect(text).not.toMatch(/\d:\d\d/);
      }
    }
  });

  it("formats a timed game in the formatter's zone, with the hero naming the zone", () => {
    expect(
      formatAll("America/Chicago", { startDate: "2026-11-23T05:00:00Z", startDay: null }),
    ).toEqual({
      card: "Nov 22, 2026, 11:00 PM",
      hero: "Sunday, Nov 22, 2026, 11:00 PM CST",
      short: "Nov 22 · 11:00 PM",
      notification: "Nov 22, 2026",
    });
  });

  it.each([
    ["America/New_York", "2026-07-04T23:00:00Z", "2026-07-04T19:00"],
    ["America/New_York", "2026-12-05T00:00:00Z", "2026-12-04T19:00"],
    ["America/New_York", "2026-07-04T04:00:00Z", "2026-07-04T00:00"],
    ["Asia/Tokyo", "2026-07-04T23:00:00Z", "2026-07-05T08:00"],
  ])("localDateTimeIn is the clock time in %s at %s", (timeZone, moment, expected) => {
    expect(localDateTimeIn(new Date(moment), timeZone)).toBe(expected);
  });

  it.each(["2026-07-04T19:00", "2026-07-04T19:00:30"])(
    "formatLocalDateTime prints %s as it is in every zone",
    (local) => {
      for (const timeZone of ["Pacific/Kiritimati", "Pacific/Pago_Pago"]) {
        const format = createFormatter({ locale: "en", timeZone });
        expect(formatLocalDateTime(format, local).replace(/\s+/g, " ")).toBe(
          "July 4, 2026 at 7:00 PM",
        );
      }
    },
  );
});

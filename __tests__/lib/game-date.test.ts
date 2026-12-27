import { createFormatter } from "next-intl";
import { describe, expect, it } from "vitest";
import {
  calendarDayToDate,
  formatGameDate,
  formatLocalDateTime,
  formatViewerTime,
  gameDateTimeAttr,
  isDateOnly,
  localDateTimeIn,
  type GameDateSource,
  type GameDateStyle,
} from "@/lib/game-date";

const inNewYorkInJuly: GameDateSource = {
  startDate: "2026-07-04T23:00:00Z",
  localStart: "2026-07-04T19:00",
  startDay: null,
  timeZone: "America/New_York",
};

const loggedDay: GameDateSource = {
  startDate: "2026-11-21T11:00:00Z",
  localStart: "2026-11-22T00:00",
  startDay: "2026-11-22",
  timeZone: "Pacific/Auckland",
};

function plainSpaces(text: string | null) {
  return text && text.replace(/\s+/g, " ");
}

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
    expect(gameDateTimeAttr(loggedDay)).toBe("2026-11-22");
    expect(gameDateTimeAttr(inNewYorkInJuly)).toBe("2026-07-04T23:00:00Z");
  });

  it("formats a date-only game as the same calendar day in every zone, without a time", () => {
    for (const timeZone of ["Pacific/Kiritimati", "Pacific/Pago_Pago"]) {
      const formatted = formatAll(timeZone, loggedDay);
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

  it("prints the clock time at the place in every style, whatever the formatter's zone", () => {
    for (const timeZone of ["UTC", "Asia/Tokyo"]) {
      expect(formatAll(timeZone, inNewYorkInJuly)).toEqual({
        card: "Jul 4, 2026, 7:00 PM",
        hero: "Saturday, Jul 4, 2026, 7:00 PM EDT",
        short: "Jul 4 · 7:00 PM",
        notification: "Jul 4, 2026",
      });
    }
  });

  it.each([
    ["America/New_York", "2026-12-05T00:00:00Z", "2026-12-04T19:00", "7:00 PM EST"],
    ["Asia/Tokyo", "2026-07-04T10:00:00Z", "2026-07-04T19:00:30", "7:00 PM GMT+9"],
    ["Mars/Olympus", "2026-07-04T10:00:00Z", "2026-07-04T19:00", "7:00 PM Mars/Olympus"],
  ])("the hero names the zone %s", (timeZone, startDate, localStart, expected) => {
    const game = { startDate, localStart, startDay: null, timeZone };
    expect(formatAll("UTC", game).hero).toMatch(new RegExp(`, ${expected.replace("+", "\\+")}$`));
  });

  it.each([
    ["on another clock", "America/Los_Angeles", inNewYorkInJuly, "4:00 PM"],
    ["on another day", "Asia/Tokyo", inNewYorkInJuly, "Jul 5, 8:00 AM"],
    ["in the same zone", "America/New_York", inNewYorkInJuly, null],
    ["in another zone with the same clock", "America/Toronto", inNewYorkInJuly, null],
    [
      "in the same zone, for a start with seconds",
      "America/New_York",
      { ...inNewYorkInJuly, startDate: "2026-07-04T23:00:30Z", localStart: "2026-07-04T19:00:30" },
      null,
    ],
    [
      "on the day the clocks change",
      "America/Los_Angeles",
      { ...inNewYorkInJuly, startDate: "2027-03-14T16:00:00Z", localStart: "2027-03-14T12:00" },
      "9:00 AM",
    ],
    ["for a day without a time", "America/Los_Angeles", loggedDay, null],
  ])("formatViewerTime %s", (_when, viewerTimeZone, game, expected) => {
    const format = createFormatter({ locale: "en", timeZone: "UTC" });
    expect(plainSpaces(formatViewerTime(format, game, viewerTimeZone))).toBe(expected);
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

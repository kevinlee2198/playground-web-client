import { createFormatter } from "next-intl";
import { describe, expect, it } from "vitest";
import {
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
  const styles: GameDateStyle[] = ["card", "hero", "line", "short", "notification", "day", "clock"];
  return Object.fromEntries(
    styles.map((style) => [style, formatGameDate(format, game, style).replace(/\s+/g, " ")]),
  ) as Record<GameDateStyle, string>;
}

describe("game-date", () => {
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
        line: "Sun, Nov 22",
        short: "Nov 22",
        notification: "Nov 22, 2026",
        day: "Sunday, Nov 22, 2026",
        clock: "Nov 22",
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
        line: "Sat, Jul 4 · 7:00 PM",
        short: "Jul 4 · 7:00 PM",
        notification: "Jul 4, 2026",
        day: "Saturday, Jul 4, 2026",
        clock: "7:00 PM",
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
    ["a day early", "2026-07-03T22:30:00Z", "Friday, Jul 3, 2026, 6:30 PM EDT"],
    ["late, on the next day in UTC", "2026-07-05T03:10:00Z", "Saturday, Jul 4, 2026, 11:10 PM EDT"],
    ["after the clocks changed", "2026-12-05T00:00:00Z", "Friday, Dec 4, 2026, 7:00 PM EST"],
  ])("a game started %s is shown by its real start at the place", (_when, startedAt, expected) => {
    const started = { ...inNewYorkInJuly, startedAt };
    for (const timeZone of ["UTC", "Asia/Tokyo"]) {
      expect(formatAll(timeZone, started).hero).toBe(expected);
    }
    expect(gameDateTimeAttr(started)).toBe(startedAt);
  });

  it("a game nobody started is shown by its plan", () => {
    const planned = { ...inNewYorkInJuly, startedAt: null };
    expect(formatAll("UTC", planned).hero).toBe("Saturday, Jul 4, 2026, 7:00 PM EDT");
    expect(gameDateTimeAttr(planned)).toBe("2026-07-04T23:00:00Z");
  });

  it("a recorded day stays that day, also with a real start", () => {
    const started = { ...loggedDay, startedAt: "2026-11-25T11:00:00Z" };
    expect(formatAll("UTC", started).hero).toBe("Sunday, Nov 22, 2026");
    expect(gameDateTimeAttr(started)).toBe("2026-11-22");
  });

  it("a started game in a zone the device does not know keeps the place's clock", () => {
    const started = {
      ...inNewYorkInJuly,
      timeZone: "Mars/Olympus",
      startedAt: "2026-07-05T00:10:00Z",
    };
    expect(formatAll("UTC", started).hero).toBe("Saturday, Jul 4, 2026, 8:10 PM Mars/Olympus");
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

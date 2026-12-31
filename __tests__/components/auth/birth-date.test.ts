import { expect, it } from "vitest";
import { readBirthDate } from "@/components/auth/birth-date";

const NOON = new Date("2026-12-31T12:00:00Z");

const entered = (month: string | null, day: string, year: string) => ({ month, day, year });

it.each([
  ["a birthday that was this year", entered("3", "3", "2002"), "2002-03-03", 24],
  ["a birthday that is today", entered("12", "31", "2008"), "2008-12-31", 18],
  ["today", entered("12", "31", "2026"), "2026-12-31", 0],
  ["spaces around the numbers", entered("3", " 3 ", " 2002 "), "2002-03-03", 24],
])("reads %s", (_what, date, birthDate, age) => {
  expect(readBirthDate(date, NOON)).toEqual({ birthDate, age });
});

it("is a year younger until the birthday has come, by the server's day", () => {
  const date = entered("1", "1", "2009");
  expect(readBirthDate(date, new Date("2026-12-31T23:59:00Z"))?.age).toBe(17);
  expect(readBirthDate(date, new Date("2027-01-01T00:00:00Z"))?.age).toBe(18);
});

it("somebody born on February 29 turns older on March 1", () => {
  const date = entered("2", "29", "2008");
  expect(readBirthDate(date, new Date("2026-02-28T12:00:00Z"))?.age).toBe(17);
  expect(readBirthDate(date, new Date("2026-03-01T12:00:00Z"))?.age).toBe(18);
});

it.each([
  ["nothing", entered(null, "", "")],
  ["no month", entered(null, "3", "2002")],
  ["no day", entered("3", "", "2002")],
  ["no year", entered("3", "3", "")],
  ["a day the month does not have", entered("2", "30", "2002")],
  ["February 29 of another year", entered("2", "29", "2001")],
  ["a year of two digits", entered("3", "3", "02")],
  ["a year of five digits", entered("3", "3", "20020")],
  ["something that is no number", entered("3", "3rd", "2002")],
  ["tomorrow", entered("1", "1", "2027")],
  ["more than 120 years ago", entered("12", "31", "1905")],
])("does not take %s for a birth date", (_what, date) => {
  expect(readBirthDate(date, NOON)).toBeNull();
});

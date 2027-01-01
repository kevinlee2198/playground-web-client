import { firstDayAfter } from "@/features/group/weekly-game/first-day-after";
import { expect, it } from "vitest";

const THURSDAY = "2031-01-02";

it.each([
  ["2031-01-16", "2031-01-17"],
  ["2031-02-28", "2031-03-01"],
  ["2031-12-31", "2032-01-01"],
])("begins the day after %s when it is every week", (lastDay, firstDay) => {
  expect(firstDayAfter(lastDay, { firstDay: THURSDAY, everyWeeks: 1 })).toBe(firstDay);
});

it.each([
  ["in a week with a game", "2031-01-14", "2031-01-15"],
  ["on the Sunday before such a week", "2031-01-12", "2031-01-13"],
  ["in a week between", "2031-01-07", "2031-01-13"],
  ["on the Sunday before a week between", "2031-01-19", "2031-01-27"],
  ["in the week between that the clocks change in", "2031-03-06", "2031-03-10"],
])("keeps every second week when the last day is %s", (_, lastDay, firstDay) => {
  expect(firstDayAfter(lastDay, { firstDay: THURSDAY, everyWeeks: 2 })).toBe(firstDay);
});

it("begins the day after when every week becomes every second week", () => {
  expect(firstDayAfter("2031-01-07", { firstDay: THURSDAY, everyWeeks: 1 }, 2)).toBe("2031-01-08");
});

it("begins when the old one would have, if that one ends before its first game", () => {
  expect(firstDayAfter("2031-01-07", { firstDay: "2031-01-30", everyWeeks: 2 })).toBe("2031-01-30");
});

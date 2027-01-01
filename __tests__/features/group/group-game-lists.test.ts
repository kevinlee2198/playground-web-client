import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { groupGameLists } from "@/features/group/group-game-lists";

const MIDNIGHT_IN_NEW_YORK = "2027-01-06T05:00:00Z";

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2027-01-07T01:30:00Z") });
});

afterEach(() => {
  vi.useRealTimers();
});

function listsWith(startDate: string, gameStatus: string) {
  const lists = groupGameLists({ id: "7", timezone: "America/New_York" });
  const start = Date.parse(startDate);
  return Object.entries(lists)
    .filter(
      ([, { filter: { statuses, startAfter, startBefore } }]) =>
        (!statuses || (statuses as string[]).includes(gameStatus)) &&
        (!startAfter || start >= Date.parse(startAfter)) &&
        (!startBefore || start <= Date.parse(startBefore)),
    )
    .map(([name]) => name);
}

it.each([
  ["planned for next week", "2027-01-13T00:00:00Z", "SCHEDULED", ["dates"]],
  ["planned for the first moment of today", MIDNIGHT_IN_NEW_YORK, "SCHEDULED", ["dates"]],
  ["planned for an hour ago and not started", "2027-01-07T00:30:00Z", "SCHEDULED", ["dates"]],
  ["planned for the last moment of yesterday", "2027-01-06T04:59:00Z", "SCHEDULED", ["earlier"]],
  ["cancelled for this morning", "2027-01-06T15:00:00Z", "CANCELLED", ["dates"]],
  ["cancelled for yesterday", "2027-01-05T00:00:00Z", "CANCELLED", []],
  ["played right now", "2027-01-07T00:30:00Z", "IN_PROGRESS", ["underWay"]],
  ["under way since yesterday", "2027-01-06T04:30:00Z", "IN_PROGRESS", ["underWay"]],
  ["started a day before its time", "2027-01-08T00:30:00Z", "IN_PROGRESS", ["underWay"]],
  ["over since this morning", "2027-01-06T15:00:00Z", "COMPLETE", ["today"]],
  ["over before its planned time", "2027-01-08T15:00:00Z", "FINALIZED", ["today"]],
  ["over since last week", "2026-12-30T00:00:00Z", "FINALIZED", ["earlier"]],
  ["forfeited this morning", "2027-01-06T15:00:00Z", "FORFEITED", ["today"]],
  ["forfeited last week", "2026-12-30T00:00:00Z", "FORFEITED", ["earlier"]],
])("puts a game %s in the right list", (_what, startDate, gameStatus, lists) => {
  expect(listsWith(startDate, gameStatus)).toEqual(lists);
});

it("asks for the dates soonest first, and for the results latest first", () => {
  const { dates, underWay, today, earlier } = groupGameLists({
    id: "7",
    timezone: "America/New_York",
  });

  expect([dates, underWay].map(({ sort }) => sort)).toEqual([
    "SCHEDULED_AT_ASC",
    "SCHEDULED_AT_ASC",
  ]);
  expect([today, earlier].map(({ sort }) => sort)).toEqual([
    "SCHEDULED_AT_DESC",
    "SCHEDULED_AT_DESC",
  ]);
  expect([dates, earlier].map(({ first }) => first)).toEqual([20, 20]);
});

it("begins today where the group is", () => {
  const { dates } = groupGameLists({ id: "7", timezone: "Asia/Tokyo" });

  expect(dates.filter.startAfter).toBe("2027-01-06T15:00:00Z");
});

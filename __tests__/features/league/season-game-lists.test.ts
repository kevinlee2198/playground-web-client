import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { seasonGameLists } from "@/features/league/season-game-lists";

const SEASON = { leagueId: "7", seasonId: "71" };
const MIDNIGHT_IN_NEW_YORK = "2027-01-06T05:00:00Z";
const JUST_BEFORE = "2027-01-06T04:59:59.999Z";

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2027-01-07T01:30:00Z") });
});

afterEach(() => {
  vi.useRealTimers();
});

function gameThatStarts(startDate: string, gameStatus: string) {
  return (["coming", "underWay", "earlier"] as const).filter((list) => {
    const { statuses, startAfter, startBefore } = seasonGameLists({
      ...SEASON,
      timezone: "America/New_York",
    })[list].filter;
    const start = Date.parse(startDate);
    return (
      (!statuses || (statuses as string[]).includes(gameStatus)) &&
      (!startAfter || start >= Date.parse(startAfter)) &&
      (!startBefore || start <= Date.parse(startBefore))
    );
  });
}

it.each([
  ["planned for exactly now", "2027-01-07T01:30:00Z", "SCHEDULED", ["coming"]],
  ["planned for exactly the first moment of today", MIDNIGHT_IN_NEW_YORK, "SCHEDULED", ["coming"]],
  ["planned for the last moment of yesterday", "2027-01-06T04:59:00Z", "SCHEDULED", ["earlier"]],
  ["over since this morning", "2027-01-06T15:00:00Z", "FINALIZED", ["coming"]],
  ["live since this evening", "2027-01-07T00:30:00Z", "IN_PROGRESS", ["coming"]],
  ["live since yesterday", "2027-01-06T04:30:00Z", "IN_PROGRESS", ["underWay"]],
  ["cancelled for tomorrow", "2027-01-08T00:00:00Z", "CANCELLED", ["coming"]],
  ["cancelled for yesterday", "2027-01-05T00:00:00Z", "CANCELLED", ["earlier"]],
  ["forfeited yesterday", "2027-01-05T00:00:00Z", "FORFEITED", ["earlier"]],
  ["not confirmed since yesterday", "2027-01-05T00:00:00Z", "COMPLETE", ["earlier"]],
])("puts a game %s in one list", (_what, startDate, gameStatus, lists) => {
  expect(gameThatStarts(startDate, gameStatus)).toEqual(lists);
});

it("asks for the coming games soonest first, and for the earlier ones latest first", () => {
  expect(seasonGameLists({ ...SEASON, timezone: "America/New_York" })).toEqual({
    coming: {
      ...SEASON,
      sort: "SCHEDULED_AT_ASC",
      first: 20,
      filter: { startAfter: MIDNIGHT_IN_NEW_YORK },
    },
    underWay: {
      ...SEASON,
      sort: "SCHEDULED_AT_ASC",
      first: 100,
      filter: { statuses: ["IN_PROGRESS"], startBefore: JUST_BEFORE },
    },
    earlier: {
      ...SEASON,
      sort: "SCHEDULED_AT_DESC",
      first: 20,
      filter: {
        statuses: ["SCHEDULED", "COMPLETE", "FINALIZED", "CANCELLED", "FORFEITED"],
        startBefore: JUST_BEFORE,
      },
    },
  });
});

it("asks for one team's games in every list", () => {
  const lists = seasonGameLists({ ...SEASON, timezone: "America/New_York", leagueTeamId: "9" });

  for (const { filter } of Object.values(lists)) expect(filter).toHaveProperty("leagueTeamId", "9");
});

it("begins today where the league is", () => {
  const { coming } = seasonGameLists({ ...SEASON, timezone: "Asia/Tokyo" });

  expect(coming.filter.startAfter).toBe("2027-01-06T15:00:00Z");
});

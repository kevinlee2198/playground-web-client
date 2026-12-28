import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { discoverSearchOf } from "@/components/game/discover-search";

const askedFor = (queryParams: Record<string, string>) => {
  const { initialFilters, initialSort } = discoverSearchOf(queryParams);
  return { filters: JSON.parse(JSON.stringify(initialFilters)), sort: initialSort };
};

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-06-15T12:00:00Z") });
});

afterEach(() => {
  vi.useRealTimers();
});

it("asks for the newest games from a week ago until 30 days from now", () => {
  expect(askedFor({ sportType: "TENNIS" })).toEqual({
    filters: {
      startAfter: "2026-06-08T12:00:00.000Z",
      startBefore: "2026-07-15T12:00:00.000Z",
      sportType: "TENNIS",
    },
    sort: { field: "START_DATE", direction: "DESC" },
  });
});

it("asks for the nearest games, however far ahead, when it has a location", () => {
  expect(askedFor({ lat: "30.27", lng: "-97.74", radius: "10" })).toEqual({
    filters: {
      startAfter: "2026-06-08T12:00:00.000Z",
      nearLocation: { latitude: 30.27, longitude: -97.74, radiusMeters: 16093.44 },
    },
    sort: { field: "DISTANCE", direction: "ASC" },
  });
});

it("asks for planned games in the same days as for all games", () => {
  expect(askedFor({ gameStatus: "SCHEDULED" }).filters).toEqual({
    startAfter: "2026-06-08T12:00:00.000Z",
    startBefore: "2026-07-15T12:00:00.000Z",
    gameStatuses: ["SCHEDULED"],
  });
});

it("asks for the finished games of the last 30 days, also one with its planned day ahead", () => {
  expect(askedFor({ gameStatus: "COMPLETE" }).filters).toEqual({
    startAfter: "2026-05-16T12:00:00.000Z",
    gameStatuses: ["COMPLETE", "FINALIZED", "FORFEITED"],
  });
});

it("asks for every live game, whatever its planned day", () => {
  const nearLocation = { latitude: 30.27, longitude: -97.74, radiusMeters: 16093.44 };

  expect(askedFor({ gameStatus: "IN_PROGRESS" }).filters).toEqual({
    gameStatuses: ["IN_PROGRESS"],
  });
  expect(
    askedFor({
      gameStatus: "IN_PROGRESS",
      sportType: "TENNIS",
      lat: "30.27",
      lng: "-97.74",
      radius: "10",
    }).filters,
  ).toEqual({ gameStatuses: ["IN_PROGRESS"], sportType: "TENNIS", nearLocation });
});

it("takes CANCELLED, which no chip shows, for no filter", () => {
  const search = discoverSearchOf({ gameStatus: "CANCELLED" });

  expect(search.statusChoice).toBeNull();
  expect(search.initialFilters.gameStatuses).toBeUndefined();
});

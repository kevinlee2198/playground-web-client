import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { discoverSearchOf } from "@/features/find-games/discover-search";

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

it("asks for the live games, those over in the last week and those of the next 30 days, newest first", () => {
  expect(askedFor({ sportType: "TENNIS" })).toEqual({
    filters: {
      activeAfter: "2026-06-08T12:00:00.000Z",
      startBefore: "2026-07-15T12:00:00.000Z",
      sportType: "TENNIS",
    },
    sort: { field: "START_DATE", direction: "DESC" },
  });
});

it("asks for the nearest games, however far ahead, when it has a location", () => {
  expect(askedFor({ lat: "30.27", lng: "-97.74", radius: "10" })).toEqual({
    filters: {
      activeAfter: "2026-06-08T12:00:00.000Z",
      nearLocation: { latitude: 30.27, longitude: -97.74, radiusMeters: 16093.44 },
    },
    sort: { field: "DISTANCE", direction: "ASC" },
  });
});

it.each([
  { gameStatus: "SCHEDULED", gameStatuses: ["SCHEDULED"] },
  { gameStatus: "IN_PROGRESS", gameStatuses: ["IN_PROGRESS"] },
  { gameStatus: "COMPLETE", gameStatuses: ["COMPLETE", "FINALIZED", "FORFEITED"] },
])("asks under $gameStatus for a part of what it asks for under All", ({ gameStatus, gameStatuses }) => {
  const near = { lat: "30.27", lng: "-97.74", radius: "10" };

  expect(askedFor({ gameStatus }).filters).toEqual({ ...askedFor({}).filters, gameStatuses });
  expect(askedFor({ ...near, gameStatus }).filters).toEqual({
    ...askedFor(near).filters,
    gameStatuses,
  });
});

it("takes CANCELLED, which no chip shows, for no filter", () => {
  const search = discoverSearchOf({ gameStatus: "CANCELLED" });

  expect(search.statusChoice).toBeNull();
  expect(search.initialFilters.gameStatuses).toBeUndefined();
});

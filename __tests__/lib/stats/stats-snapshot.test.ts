import { describe, expect, it } from "vitest";
import { SportType } from "@/graphql/enums.generated";
import { SPORT_CATEGORIES } from "@/lib/stats/categories";
import type { GameStatsFragment } from "@/lib/stats/game-stats.generated";
import { statsSnapshotOf } from "@/lib/stats/stats-snapshot";
import { mockGameStats, mockTennisStatsRow } from "../../../tests/fixtures/mock-data/game-stats";
import { CATEGORY_KEYS } from "../../helpers/stat-fields";
import { unknownSport } from "../../helpers/unknown-sport";

const EVERY_LIST_EMPTY = Object.fromEntries(
  CATEGORY_KEYS.map((category) => [category, []]),
) as unknown as GameStatsFragment;

describe.each(Object.values(SportType))("the statistics of a %s game", (sportType) => {
  function everyCategory(value: unknown) {
    return Object.fromEntries(SPORT_CATEGORIES[sportType].map((category) => [category, value]));
  }

  it("have the sport's categories and no other", () => {
    expect(statsSnapshotOf(sportType, EVERY_LIST_EMPTY)).toEqual(everyCategory([]));
  });

  it("are null, not empty, in each of them when they could not be read", () => {
    expect(statsSnapshotOf(sportType, null)).toEqual(everyCategory(null));
  });
});

it("leaves out the rows of hidden players", () => {
  const alice = mockTennisStatsRow({ id: "1" });
  const hidden = mockTennisStatsRow({ id: "2", user: { __typename: "HiddenUser" } });

  expect(statsSnapshotOf(SportType.TENNIS, mockGameStats({ TENNIS: [hidden, alice] }))).toEqual({
    TENNIS: [alice],
  });
});

it("has nothing for a sport the app does not know", () => {
  expect(statsSnapshotOf(unknownSport.sportType, EVERY_LIST_EMPTY)).toEqual({});
});

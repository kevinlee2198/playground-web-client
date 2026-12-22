import { describe, it, expect, vi, beforeEach } from "vitest";
import { jsonToGraphQLQuery } from "json-to-graphql-query";

const { mockAuthMutate } = vi.hoisted(() => ({
  mockAuthMutate: vi.fn(),
}));

vi.mock("@/lib/graphql-request", () => ({
  authMutate: mockAuthMutate,
}));

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

import {
  saveBaseballBattingStats,
  saveBaseballBattingStatsBulk,
  saveBaseballFieldingStats,
  saveBaseballFieldingStatsBulk,
  saveBaseballPitchingStats,
  saveBaseballPitchingStatsBulk,
} from "@/app/[locale]/game/baseball-stats-actions";
import {
  saveBasketballStats,
  saveBasketballStatsBulk,
} from "@/app/[locale]/game/basketball-stats-actions";
import {
  saveFootballDefensiveStats,
  saveFootballDefensiveStatsBulk,
  saveFootballOffensiveStats,
  saveFootballOffensiveStatsBulk,
  saveFootballSpecialTeamsStats,
  saveFootballSpecialTeamsStatsBulk,
} from "@/app/[locale]/game/football-stats-actions";
import {
  savePickleballStats,
  savePickleballStatsBulk,
} from "@/app/[locale]/game/pickleball-stats-actions";
import { saveTennisStats, saveTennisStatsBulk } from "@/app/[locale]/game/tennis-stats-actions";
import {
  saveVolleyballStats,
  saveVolleyballStatsBulk,
} from "@/app/[locale]/game/volleyball-stats-actions";
import { validateOperation } from "../../helpers/schema-contract";

const single = { userId: "2", gameId: "1" };
const bulk = [{ userId: "2" }];

const rows: [string, () => Promise<unknown>][] = [
  ["saveBasketballStats", () => saveBasketballStats(single)],
  ["saveBasketballStatsBulk", () => saveBasketballStatsBulk("1", bulk)],
  ["savePickleballStats", () => savePickleballStats(single)],
  ["savePickleballStatsBulk", () => savePickleballStatsBulk("1", bulk)],
  ["saveVolleyballStats", () => saveVolleyballStats(single)],
  ["saveVolleyballStatsBulk", () => saveVolleyballStatsBulk("1", bulk)],
  ["saveTennisStats", () => saveTennisStats(single)],
  ["saveTennisStatsBulk", () => saveTennisStatsBulk("1", bulk)],
  ["saveFootballOffensiveStats", () => saveFootballOffensiveStats(single)],
  ["saveFootballOffensiveStatsBulk", () => saveFootballOffensiveStatsBulk("1", bulk)],
  ["saveFootballDefensiveStats", () => saveFootballDefensiveStats(single)],
  ["saveFootballDefensiveStatsBulk", () => saveFootballDefensiveStatsBulk("1", bulk)],
  ["saveFootballSpecialTeamsStats", () => saveFootballSpecialTeamsStats(single)],
  ["saveFootballSpecialTeamsStatsBulk", () => saveFootballSpecialTeamsStatsBulk("1", bulk)],
  ["saveBaseballBattingStats", () => saveBaseballBattingStats(single)],
  ["saveBaseballBattingStatsBulk", () => saveBaseballBattingStatsBulk("1", bulk)],
  ["saveBaseballPitchingStats", () => saveBaseballPitchingStats(single)],
  ["saveBaseballPitchingStatsBulk", () => saveBaseballPitchingStatsBulk("1", bulk)],
  ["saveBaseballFieldingStats", () => saveBaseballFieldingStats(single)],
  ["saveBaseballFieldingStatsBulk", () => saveBaseballFieldingStatsBulk("1", bulk)],
];

describe("stats save selections", () => {
  beforeEach(() => {
    mockAuthMutate.mockReset();
    mockAuthMutate.mockResolvedValue({ data: null, errors: [{ message: "stop" }] });
  });

  it.each(rows)("%s selects the stat row's user through ... on User and validates", async (_name, call) => {
    await call();
    const sent = mockAuthMutate.mock.calls[0][0];
    expect(jsonToGraphQLQuery({ mutation: sent })).toContain(
      "user { __typename ... on User { id displayName } }",
    );
    expect(validateOperation("mutation", sent)).toEqual([]);
  });
});

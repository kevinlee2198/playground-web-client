import { beforeEach, describe, expect, it, vi } from "vitest";

const { authRequest } = vi.hoisted(() => ({ authRequest: vi.fn() }));

vi.mock("@/lib/graphql/request", () => ({ authRequest }));

import * as documents from "@/app/[locale]/game/[id]/game-stats.generated";
import { loadGameStats } from "@/app/[locale]/game/[id]/load-game-stats";
import { GameStatus, SportType } from "@/graphql/enums.generated";
import { compareSelections } from "../../helpers/selection-comparison";
import { unknownSport } from "../../helpers/unknown-sport";

const FIELDS = {
  [SportType.BASKETBALL]: ["basketballStats"],
  [SportType.PICKLEBALL]: ["pickleballStats"],
  [SportType.TENNIS]: ["tennisStats"],
  [SportType.VOLLEYBALL]: ["volleyballStats"],
  [SportType.BASEBALL]: [
    "baseballBattingStats",
    "baseballPitchingStats",
    "baseballFieldingStats",
  ],
  [SportType.FOOTBALL]: [
    "footballOffensiveStats",
    "footballDefensiveStats",
    "footballSpecialTeamsStats",
  ],
} satisfies Record<SportType, string[]>;

const sports = Object.entries(FIELDS) as [SportType, string[]][];
const rows = [{ node: { id: "1" } }];

function documentOf(field: string) {
  const name = `Game${field[0].toUpperCase()}${field.slice(1)}Document`;
  return documents[name as keyof typeof documents];
}

function statsOf(sportType: SportType, gameStatus: GameStatus = GameStatus.COMPLETE) {
  return loadGameStats({ id: "42", sportType, gameStatus });
}

function valuesFor(fields: string[], value: unknown) {
  return Object.fromEntries(fields.map((field) => [field, value]));
}

beforeEach(() => {
  authRequest.mockReset();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe.each(sports)("the stats of a %s game", (sportType, fields) => {
  it("come from that sport's documents, for this game", async () => {
    authRequest.mockResolvedValue({ data: valuesFor(fields, { edges: rows }) });

    expect(await statsOf(sportType)).toEqual(valuesFor(fields, rows));
    expect(authRequest.mock.calls).toEqual(
      fields.map((field) => [documentOf(field), { gameId: "42" }]),
    );
  });

  it.each([
    ["the field is null", () => authRequest.mockResolvedValue({ data: valuesFor(fields, null) })],
    ["there is no data", () => authRequest.mockResolvedValue({ errors: [{ message: "no" }] })],
    ["the request throws", () => authRequest.mockRejectedValue(new Error("503"))],
  ])("are null, not empty, when %s", async (_when, answer) => {
    answer();

    expect(await statsOf(sportType)).toEqual(valuesFor(fields, null));
  });

  it("are shown when errors came with them", async () => {
    authRequest.mockResolvedValue({
      data: valuesFor(fields, { edges: rows }),
      errors: [{ message: "part of it failed" }],
    });

    expect(await statsOf(sportType)).toEqual(valuesFor(fields, rows));
  });
});

it.each(sports.flatMap(([, fields]) => fields))("reads the version of each row of %s", (field) => {
  const document = documentOf(field);

  expect(compareSelections(document, document).same).toContainEqual(
    expect.stringMatching(/\.edges\/\w+\.node\/\w+\.version$/),
  );
});

it("keeps the football stats that loaded when one read fails", async () => {
  authRequest.mockImplementation(async (document: unknown) => {
    if (document === documents.GameFootballDefensiveStatsDocument) throw new Error("503");
    return {
      data: {
        footballOffensiveStats: { edges: rows },
        footballSpecialTeamsStats: { edges: [] },
      },
    };
  });

  expect(await statsOf(SportType.FOOTBALL)).toEqual({
    footballOffensiveStats: rows,
    footballDefensiveStats: null,
    footballSpecialTeamsStats: [],
  });
});

it("starts the reads of a sport with several tables together", () => {
  authRequest.mockReturnValue(new Promise(() => {}));

  void statsOf(SportType.BASEBALL);

  expect(authRequest).toHaveBeenCalledTimes(3);
});

it.each([
  ["a game that has not started", SportType.TENNIS, GameStatus.SCHEDULED],
  ["a sport the app does not know", unknownSport.sportType, GameStatus.COMPLETE],
])("reads nothing for %s", async (_what, sportType, gameStatus) => {
  expect(await statsOf(sportType, gameStatus)).toEqual({});
  expect(authRequest).not.toHaveBeenCalled();
});

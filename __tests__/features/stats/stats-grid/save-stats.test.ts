import { readFileSync } from "node:fs";
import { assertEnumType, assertInputObjectType, buildSchema } from "graphql";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/graphql/access-token", () => import("../../../helpers/accepted-token"));
vi.mock("@/lib/env", () => ({ env: { API_SERVER_URL: "http://backend" } }));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));

import { changesOf, saveStats } from "@/features/stats/stats-grid/save-stats";
import { STAT_CATEGORIES } from "@/features/stats/categories";
import { describeChange, stubBackend } from "../../../helpers/game-action";
import { CATEGORY_KEYS, saveDocumentOf } from "../../../helpers/stat-fields";

const schema = buildSchema(readFileSync("schema.graphqls", "utf8"));

describe("what is sent of the entries", () => {
  it("sends typed numbers as set and taps as amounts, one change per player", () => {
    const changes = changesOf({
      "7": {
        inningsPitched: { shown: 6.1, send: { add: 4 } },
        walks: { shown: 0, send: { set: 0 } },
        strikeouts: { shown: null, send: { set: null } },
        win: { shown: true, send: { set: true } },
      },
      "8": { hitsAllowed: { shown: 2, send: { add: -1 } } },
    });

    expect(changes).toEqual([
      {
        athleteId: "7",
        set: { walks: 0, strikeouts: null, win: true },
        increments: [{ field: "INNINGS_PITCHED", by: 4 }],
      },
      { athleteId: "8", set: {}, increments: [{ field: "HITS_ALLOWED", by: -1 }] },
    ]);
  });

  it.each(CATEGORY_KEYS)("names every field a person can enter as the schema does: %s", (category) => {
    const { definition, typeName } = STAT_CATEGORIES[category];
    const row = Object.fromEntries(
      Object.keys(definition.inputs).map((field) => [field, { shown: null, send: { set: null } }]),
    );
    const fields = assertInputObjectType(schema.getType(`${typeName}Values`)).getFields();

    const [{ set }] = changesOf({ "7": row });

    expect(Object.keys(set).sort()).toEqual(Object.keys(fields).sort());
  });

  it.each(CATEGORY_KEYS)("names every field a person can tap as the schema does: %s", (category) => {
    const { definition, typeName } = STAT_CATEGORIES[category];
    const tappable = Object.entries(definition.inputs).filter(([, kind]) => kind !== "flag");
    const row = Object.fromEntries(
      tappable.map(([field]) => [field, { shown: 1, send: { add: 1 } }]),
    );
    const fields = assertEnumType(schema.getType(typeName.replace(/s$/, "Field"))).getValues();

    const [{ increments }] = changesOf({ "7": row });

    expect(increments.map(({ field }) => field).sort()).toEqual(
      fields.map(({ name }) => name).sort(),
    );
  });
});

describe("sends one category to its own action", () => {
  stubBackend();

  describe.each(CATEGORY_KEYS)("%s", (category) => {
    const { typeName } = STAT_CATEGORIES[category];

    describeChange("saveStats", {
      call: (owner) =>
        saveStats(category, owner, "1", "request-1", {
          "7": { assists: { shown: 5, send: { set: 5 } } },
        }),
      document: saveDocumentOf(category),
      answer: { [`save${typeName}`]: { __typename: `Save${typeName}Response`, stats: [] } },
      input: {
        gameId: "1",
        requestId: "request-1",
        stats: [{ athleteId: "7", set: { assists: 5 }, increments: [] }],
      },
      refreshes: false,
    });
  });
});

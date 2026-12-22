import { ratio, type StatsDefinition } from "@/lib/stats/definition";
import type { VolleyballStatsRowFragment } from "@/lib/stats/volleyball.generated";

export const volleyballStatsDefinition: StatsDefinition<VolleyballStatsRowFragment> = {
  category: "VOLLEYBALL",
  namespace: "game.stats.volleyball",
  defaultSort: "points",
  columns: [
    { kind: "field", key: "kills", highlight: true },
    { kind: "field", key: "aces", highlight: true },
    { kind: "field", key: "blocks", highlight: true },
    { kind: "field", key: "digs", highlight: true },
    { kind: "field", key: "assists", highlight: true },
    { kind: "field", key: "points", highlight: true },
    { kind: "field", key: "attackErrors" },
    { kind: "field", key: "attackAttempts" },
    {
      kind: "computed",
      label: "hittingPercentage",
      value: (row) =>
        row.kills == null || row.attackErrors == null
          ? null
          : ratio(row.kills - row.attackErrors, row.attackAttempts),
      format: { style: "decimal", digits: 3 },
    },
    { kind: "field", key: "serviceErrors" },
    { kind: "field", key: "blockErrors" },
    { kind: "field", key: "receptionErrors" },
  ],
  inputs: {
    kills: "count",
    aces: "count",
    blocks: "count",
    digs: "count",
    assists: "count",
    attackErrors: "count",
    attackAttempts: "count",
    serviceErrors: "count",
    blockErrors: "count",
    receptionErrors: "count",
  },
  rules: [
    { kind: "notMore", parts: ["kills", "attackErrors"], limit: "attackAttempts", code: "ATTACKS_EXCEED_ATTEMPTS" },
  ],
};

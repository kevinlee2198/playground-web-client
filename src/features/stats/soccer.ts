import { pairRules, type StatsDefinition } from "@/features/stats/definition";
import type { SoccerStatsRowFragment } from "@/features/stats/soccer.generated";

export const soccerStatsDefinition: StatsDefinition<SoccerStatsRowFragment> = {
  category: "SOCCER",
  namespace: "soccer",
  defaultSort: "goals",
  columns: [
    { kind: "field", key: "goals", highlight: true },
    { kind: "field", key: "assists", highlight: true },
    { kind: "field", key: "saves", highlight: true },
    { kind: "madeAttempted", label: "shotsOnTarget", made: "shotsOnTarget", attempted: "shots" },
    { kind: "field", key: "yellowCards" },
    { kind: "field", key: "redCards" },
  ],
  inputs: {
    goals: "count",
    assists: "count",
    saves: "count",
    shotsOnTarget: "count",
    shots: "count",
    yellowCards: "count",
    redCards: "count",
  },
  rules: pairRules(["shotsOnTarget", "shots"]),
};

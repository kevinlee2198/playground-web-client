import type { StatsDefinition } from "@/lib/stats/definition";
import type { BasketballStatsRowFragment } from "@/lib/stats/basketball.generated";

export const basketballStatsDefinition: StatsDefinition<BasketballStatsRowFragment> = {
  namespace: "game.stats.basketball",
  defaultSort: "points",
  columns: [
    { kind: "field", key: "points", highlight: true },
    { kind: "field", key: "assists", highlight: true },
    { kind: "field", key: "totalRebounds", highlight: true },
    { kind: "field", key: "steals", highlight: true },
    { kind: "field", key: "blocks", highlight: true },
    { kind: "field", key: "turnovers" },
    { kind: "field", key: "personalFouls" },
    { kind: "madeAttempted", label: "fieldGoals", made: "fieldGoalsMade", attempted: "fieldGoalsAttempted" },
    { kind: "field", key: "fieldGoalPercentage", format: { style: "percent" } },
    { kind: "madeAttempted", label: "threePointers", made: "threePointersMade", attempted: "threePointersAttempted" },
    { kind: "field", key: "threePointerPercentage", format: { style: "percent" } },
    { kind: "madeAttempted", label: "freeThrows", made: "freeThrowsMade", attempted: "freeThrowsAttempted" },
    { kind: "field", key: "freeThrowPercentage", format: { style: "percent" } },
  ],
};

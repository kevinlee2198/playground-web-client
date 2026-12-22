import { ratioColumn, type StatsDefinition } from "@/lib/stats/definition";
import type { TennisStatsRowFragment } from "@/lib/stats/tennis.generated";

const PERCENT = { style: "percent" } as const;

export const tennisStatsDefinition: StatsDefinition<TennisStatsRowFragment> = {
  namespace: "game.stats.tennis",
  defaultSort: "totalPointsWon",
  columns: [
    { kind: "field", key: "aces", highlight: true },
    { kind: "field", key: "doubleFaults" },
    { kind: "madeAttempted", label: "columns.firstServeIn", made: "firstServesIn", attempted: "firstServeAttempts" },
    ratioColumn("columns.firstServePercentage", "firstServesIn", "firstServeAttempts", PERCENT),
    { kind: "madeAttempted", label: "columns.firstServePointsWon", made: "firstServePointsWon", attempted: "firstServePointsPlayed" },
    ratioColumn("columns.firstServePointsWonPercentage", "firstServePointsWon", "firstServePointsPlayed", PERCENT),
    { kind: "madeAttempted", label: "columns.secondServePointsWon", made: "secondServePointsWon", attempted: "secondServePointsPlayed" },
    ratioColumn("columns.secondServePointsWonPercentage", "secondServePointsWon", "secondServePointsPlayed", PERCENT),
    { kind: "madeAttempted", label: "columns.breakPointsConverted", made: "breakPointsConverted", attempted: "breakPointsFaced" },
    ratioColumn("columns.breakPointsPercentage", "breakPointsConverted", "breakPointsFaced", PERCENT),
    { kind: "madeAttempted", label: "columns.returnPointsWon", made: "returnPointsWon", attempted: "returnPointsPlayed" },
    ratioColumn("columns.returnPointsWonPercentage", "returnPointsWon", "returnPointsPlayed", PERCENT),
    { kind: "field", key: "winners", highlight: true },
    { kind: "field", key: "unforcedErrors" },
    { kind: "field", key: "totalPointsWon", highlight: true },
  ],
};

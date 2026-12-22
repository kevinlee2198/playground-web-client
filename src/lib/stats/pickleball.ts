import type { StatsDefinition } from "@/lib/stats/definition";
import type { PickleballStatsRowFragment } from "@/lib/stats/pickleball.generated";

export const pickleballStatsDefinition: StatsDefinition<PickleballStatsRowFragment> = {
  category: "PICKLEBALL",
  namespace: "game.stats.pickleball",
  defaultSort: "pointsWon",
  columns: [
    { kind: "field", key: "pointsWon", highlight: true },
    { kind: "field", key: "aces", highlight: true },
    { kind: "field", key: "winners", highlight: true },
    { kind: "field", key: "faults" },
    { kind: "field", key: "doubleFaults" },
    { kind: "field", key: "unforcedErrors" },
    { kind: "field", key: "forcedErrors" },
    { kind: "field", key: "dinks" },
    { kind: "field", key: "drives" },
    { kind: "field", key: "drops" },
    { kind: "field", key: "lobs" },
    { kind: "field", key: "volleys" },
    { kind: "field", key: "overheads" },
  ],
  inputs: {
    pointsWon: "count",
    aces: "count",
    winners: "count",
    faults: "count",
    doubleFaults: "count",
    unforcedErrors: "count",
    forcedErrors: "count",
    dinks: "count",
    drives: "count",
    drops: "count",
    lobs: "count",
    volleys: "count",
    overheads: "count",
  },
  rules: [],
};

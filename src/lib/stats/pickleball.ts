import type { StatsDefinition } from "@/lib/stats/definition";
import type { PickleballStatsNode } from "@/lib/types/stats/pickleball";

export const pickleballStatsDefinition: StatsDefinition<PickleballStatsNode> = {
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
};

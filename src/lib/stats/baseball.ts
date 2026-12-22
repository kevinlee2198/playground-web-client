import type { StatsDefinition } from "@/lib/stats/definition";
import type {
  BaseballBattingStatsRowFragment,
  BaseballFieldingStatsRowFragment,
  BaseballPitchingStatsRowFragment,
} from "@/lib/stats/baseball.generated";

export const baseballBattingStatsDefinition: StatsDefinition<BaseballBattingStatsRowFragment> = {
  namespace: "game.stats.baseball.batting",
  defaultSort: "hits",
  columns: [
    { kind: "field", key: "atBats" },
    { kind: "field", key: "hits", highlight: true },
    { kind: "field", key: "homeRuns", highlight: true },
    { kind: "field", key: "rbi", highlight: true },
    { kind: "field", key: "runs", highlight: true },
    { kind: "field", key: "doubles" },
    { kind: "field", key: "triples" },
    { kind: "field", key: "walks" },
    { kind: "field", key: "strikeouts" },
    { kind: "field", key: "stolenBases" },
    { kind: "field", key: "caughtStealing" },
    { kind: "field", key: "hitByPitch" },
    { kind: "field", key: "sacrifices" },
    { kind: "field", key: "battingAverage", format: { style: "decimal", digits: 3 } },
  ],
};

export const baseballPitchingStatsDefinition: StatsDefinition<BaseballPitchingStatsRowFragment> = {
  namespace: "game.stats.baseball.pitching",
  defaultSort: "inningsPitched",
  columns: [
    { kind: "field", key: "strikeouts", highlight: true },
    { kind: "field", key: "inningsPitched", highlight: true },
    { kind: "field", key: "hitsAllowed" },
    { kind: "field", key: "runsAllowed" },
    { kind: "field", key: "earnedRuns" },
    { kind: "field", key: "walks" },
    { kind: "field", key: "homeRunsAllowed" },
    { kind: "field", key: "hitBatsmen" },
    { kind: "field", key: "wildPitches" },
    { kind: "field", key: "pitchCount" },
    { kind: "flag", key: "win" },
    { kind: "flag", key: "loss" },
    { kind: "flag", key: "creditedSave" },
    { kind: "field", key: "era", format: { style: "decimal", digits: 2 } },
  ],
};

export const baseballFieldingStatsDefinition: StatsDefinition<BaseballFieldingStatsRowFragment> = {
  namespace: "game.stats.baseball.fielding",
  defaultSort: "putouts",
  columns: [
    { kind: "field", key: "putouts", highlight: true },
    { kind: "field", key: "assists", highlight: true },
    { kind: "field", key: "errors" },
    { kind: "field", key: "fieldingPercentage", format: { style: "decimal", digits: 3 } },
  ],
};

import { ratioColumn, type StatsDefinition } from "@/lib/stats/definition";
import type {
  FootballDefensiveStatsRowFragment,
  FootballOffensiveStatsRowFragment,
  FootballSpecialTeamsStatsRowFragment,
} from "@/lib/stats/football.generated";

export const footballOffensiveStatsDefinition: StatsDefinition<FootballOffensiveStatsRowFragment> = {
  namespace: "game.stats.football.offensive",
  defaultSort: "passingYards",
  columns: [
    { kind: "madeAttempted", label: "completions", made: "completions", attempted: "passAttempts" },
    ratioColumn("completionPercentage", "completions", "passAttempts", { style: "percent" }),
    { kind: "field", key: "passingYards", highlight: true },
    { kind: "field", key: "rushingYards", highlight: true },
    { kind: "field", key: "receivingYards", highlight: true },
    { kind: "field", key: "passingTouchdowns", highlight: true },
    { kind: "field", key: "rushingTouchdowns", highlight: true },
    { kind: "field", key: "receivingTouchdowns", highlight: true },
    { kind: "field", key: "interceptionsThrown" },
    { kind: "field", key: "sacksTaken" },
    { kind: "field", key: "sackYardsLost" },
    { kind: "field", key: "fumbles" },
    { kind: "field", key: "fumblesLost" },
    { kind: "field", key: "targets" },
  ],
};

export const footballDefensiveStatsDefinition: StatsDefinition<FootballDefensiveStatsRowFragment> = {
  namespace: "game.stats.football.defensive",
  defaultSort: "soloTackles",
  columns: [
    {
      kind: "computed",
      label: "totalTackles",
      value: (row) =>
        row.soloTackles == null && row.assistedTackles == null
          ? null
          : (row.soloTackles ?? 0) + (row.assistedTackles ?? 0),
    },
    { kind: "field", key: "soloTackles", highlight: true },
    { kind: "field", key: "sacks", highlight: true },
    { kind: "field", key: "interceptions", highlight: true },
    { kind: "field", key: "forcedFumbles", highlight: true },
    { kind: "field", key: "assistedTackles" },
    { kind: "field", key: "tacklesForLoss" },
    { kind: "field", key: "passesDefended" },
    { kind: "field", key: "interceptionReturnYards" },
    { kind: "field", key: "interceptionReturnTouchdowns" },
    { kind: "field", key: "fumbleRecoveries" },
    { kind: "field", key: "fumbleReturnYards" },
    { kind: "field", key: "fumbleReturnTouchdowns" },
    { kind: "field", key: "safeties" },
  ],
};

export const footballSpecialTeamsStatsDefinition: StatsDefinition<FootballSpecialTeamsStatsRowFragment> = {
  namespace: "game.stats.football.specialTeams",
  defaultSort: null,
  columns: [
    { kind: "madeAttempted", label: "fieldGoals", made: "fieldGoalsMade", attempted: "fieldGoalsAttempted" },
    ratioColumn("fieldGoalPercentage", "fieldGoalsMade", "fieldGoalsAttempted", { style: "percent" }),
    { kind: "field", key: "longestFieldGoal" },
    { kind: "madeAttempted", label: "extraPoints", made: "extraPointsMade", attempted: "extraPointsAttempted" },
    { kind: "field", key: "punts" },
    { kind: "field", key: "puntYards" },
    ratioColumn("puntAverage", "puntYards", "punts", { style: "decimal", digits: 1 }),
    { kind: "field", key: "longestPunt" },
    { kind: "field", key: "puntReturns" },
    { kind: "field", key: "puntReturnYards" },
    { kind: "field", key: "puntReturnTouchdowns", highlight: true },
    { kind: "field", key: "kickReturns" },
    { kind: "field", key: "kickReturnYards" },
    { kind: "field", key: "kickReturnTouchdowns", highlight: true },
  ],
};

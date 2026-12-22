import type { SaveStatsInput } from "./base";

export interface SaveBaseballBattingStatsInput extends SaveStatsInput {
  atBats?: number | null;
  runs?: number | null;
  hits?: number | null;
  doubles?: number | null;
  triples?: number | null;
  homeRuns?: number | null;
  rbi?: number | null;
  walks?: number | null;
  strikeouts?: number | null;
  stolenBases?: number | null;
  caughtStealing?: number | null;
  hitByPitch?: number | null;
  sacrifices?: number | null;
}

export interface SaveBaseballBattingStatsData {
  userId: string;
  atBats?: number | null;
  runs?: number | null;
  hits?: number | null;
  doubles?: number | null;
  triples?: number | null;
  homeRuns?: number | null;
  rbi?: number | null;
  walks?: number | null;
  strikeouts?: number | null;
  stolenBases?: number | null;
  caughtStealing?: number | null;
  hitByPitch?: number | null;
  sacrifices?: number | null;
}

export interface SaveBaseballPitchingStatsInput extends SaveStatsInput {
  inningsPitched?: number | null;
  hitsAllowed?: number | null;
  runsAllowed?: number | null;
  earnedRuns?: number | null;
  walks?: number | null;
  strikeouts?: number | null;
  homeRunsAllowed?: number | null;
  hitBatsmen?: number | null;
  wildPitches?: number | null;
  pitchCount?: number | null;
  win?: boolean | null;
  loss?: boolean | null;
  creditedSave?: boolean | null;
}

export interface SaveBaseballPitchingStatsData {
  userId: string;
  inningsPitched?: number | null;
  hitsAllowed?: number | null;
  runsAllowed?: number | null;
  earnedRuns?: number | null;
  walks?: number | null;
  strikeouts?: number | null;
  homeRunsAllowed?: number | null;
  hitBatsmen?: number | null;
  wildPitches?: number | null;
  pitchCount?: number | null;
  win?: boolean | null;
  loss?: boolean | null;
  creditedSave?: boolean | null;
}

export interface SaveBaseballFieldingStatsInput extends SaveStatsInput {
  putouts?: number | null;
  assists?: number | null;
  errors?: number | null;
}

export interface SaveBaseballFieldingStatsData {
  userId: string;
  putouts?: number | null;
  assists?: number | null;
  errors?: number | null;
}

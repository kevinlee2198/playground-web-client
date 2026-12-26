"use server";

import type {
  SaveBaseballBattingStatsInput,
  SaveBaseballFieldingStatsInput,
  SaveBaseballPitchingStatsInput,
  SaveBasketballStatsInput,
  SaveFootballDefensiveStatsInput,
  SaveFootballOffensiveStatsInput,
  SaveFootballSpecialTeamsStatsInput,
  SavePickleballStatsInput,
  SaveTennisStatsInput,
  SaveVolleyballStatsInput,
} from "@/graphql/inputs.generated";
import { change, type Owner } from "@/lib/graphql/change";
import {
  SaveBaseballBattingStatsDocument,
  SaveBaseballFieldingStatsDocument,
  SaveBaseballPitchingStatsDocument,
  SaveBasketballStatsDocument,
  SaveFootballDefensiveStatsDocument,
  SaveFootballOffensiveStatsDocument,
  SaveFootballSpecialTeamsStatsDocument,
  SavePickleballStatsDocument,
  SaveTennisStatsDocument,
  SaveVolleyballStatsDocument,
} from "./save-stats.generated";

export async function saveBasketballStats(owner: Owner, input: SaveBasketballStatsInput) {
  return change(owner, SaveBasketballStatsDocument, { input });
}

export async function savePickleballStats(owner: Owner, input: SavePickleballStatsInput) {
  return change(owner, SavePickleballStatsDocument, { input });
}

export async function saveTennisStats(owner: Owner, input: SaveTennisStatsInput) {
  return change(owner, SaveTennisStatsDocument, { input });
}

export async function saveVolleyballStats(owner: Owner, input: SaveVolleyballStatsInput) {
  return change(owner, SaveVolleyballStatsDocument, { input });
}

export async function saveBaseballBattingStats(owner: Owner, input: SaveBaseballBattingStatsInput) {
  return change(owner, SaveBaseballBattingStatsDocument, { input });
}

export async function saveBaseballPitchingStats(
  owner: Owner,
  input: SaveBaseballPitchingStatsInput,
) {
  return change(owner, SaveBaseballPitchingStatsDocument, { input });
}

export async function saveBaseballFieldingStats(
  owner: Owner,
  input: SaveBaseballFieldingStatsInput,
) {
  return change(owner, SaveBaseballFieldingStatsDocument, { input });
}

export async function saveFootballOffensiveStats(
  owner: Owner,
  input: SaveFootballOffensiveStatsInput,
) {
  return change(owner, SaveFootballOffensiveStatsDocument, { input });
}

export async function saveFootballDefensiveStats(
  owner: Owner,
  input: SaveFootballDefensiveStatsInput,
) {
  return change(owner, SaveFootballDefensiveStatsDocument, { input });
}

export async function saveFootballSpecialTeamsStats(
  owner: Owner,
  input: SaveFootballSpecialTeamsStatsInput,
) {
  return change(owner, SaveFootballSpecialTeamsStatsDocument, { input });
}

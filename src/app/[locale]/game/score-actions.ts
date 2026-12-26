"use server";

import type { SaveGameScoreInput } from "@/graphql/inputs.generated";
import { change, type Owner } from "@/lib/graphql/change";
import { refresh } from "next/cache";
import { SaveGameScoreDocument } from "./game-score.generated";

export async function saveGameScore(owner: Owner, input: SaveGameScoreInput) {
  const outcome = await change(owner, SaveGameScoreDocument, { input });
  if (outcome.kind === "worked") refresh();
  return outcome;
}

"use server";

import type {
  ConfirmGameResultInput,
  DisputeGameResultInput,
  ForfeitGameInput,
  RecordGameWithoutScoreInput,
  ReopenGameResultInput,
  ReportGameResultInput,
  SaveGameScoreInput,
} from "@/graphql/inputs.generated";
import { change, type Owner } from "@/lib/graphql/change";
import { refresh } from "next/cache";
import {
  ConfirmGameResultDocument,
  DisputeGameResultDocument,
  ForfeitGameDocument,
  RecordGameWithoutScoreDocument,
  ReopenGameResultDocument,
  ReportGameResultDocument,
  SaveGameScoreDocument,
  WithdrawGameResultDocument,
} from "./game-score.generated";

export async function saveGameScore(owner: Owner, input: SaveGameScoreInput) {
  const outcome = await change(owner, SaveGameScoreDocument, { input });
  if (outcome.kind === "worked") refresh();
  return outcome;
}

export async function recordGameWithoutScore(owner: Owner, input: RecordGameWithoutScoreInput) {
  const outcome = await change(owner, RecordGameWithoutScoreDocument, { input });
  if (outcome.kind === "worked") refresh();
  return outcome;
}

export async function reportGameResult(owner: Owner, input: ReportGameResultInput) {
  const outcome = await change(owner, ReportGameResultDocument, { input });
  if (outcome.kind === "worked") refresh();
  return outcome;
}

export async function confirmGameResult(owner: Owner, input: ConfirmGameResultInput) {
  const outcome = await change(owner, ConfirmGameResultDocument, { input });
  if (outcome.kind === "worked") refresh();
  return outcome;
}

export async function disputeGameResult(owner: Owner, input: DisputeGameResultInput) {
  const outcome = await change(owner, DisputeGameResultDocument, { input });
  if (outcome.kind === "worked") refresh();
  return outcome;
}

export async function withdrawGameResult(owner: Owner, gameId: string) {
  const outcome = await change(owner, WithdrawGameResultDocument, { input: { gameId } });
  if (outcome.kind === "worked") refresh();
  return outcome;
}

export async function reopenGameResult(owner: Owner, input: ReopenGameResultInput) {
  const outcome = await change(owner, ReopenGameResultDocument, { input });
  if (outcome.kind === "worked") refresh();
  return outcome;
}

export async function forfeitGame(owner: Owner, input: ForfeitGameInput) {
  const outcome = await change(owner, ForfeitGameDocument, { input });
  if (outcome.kind === "worked") refresh();
  return outcome;
}

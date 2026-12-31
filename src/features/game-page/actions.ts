"use server";

import type { CancelGameInput, CreateGameInput, LogGameInput } from "@/graphql/inputs.generated";
import { change, type Owner } from "@/lib/graphql/change";
import { refresh } from "next/cache";
import {
  AddGameEditorDocument,
  RemoveGameEditorDocument,
  TransferGameOwnershipDocument,
} from "./game-editors.generated";
import {
  CancelGameDocument,
  CreateGameDocument,
  DeleteGameDocument,
  EndGameDocument,
  FinalizeGameResultsDocument,
  LogGameDocument,
  ResumeGameDocument,
  StartGameDocument,
  UnfinalizeGameResultsDocument,
  UpdateGameDocument,
} from "./game-lifecycle.generated";
import { type GameUpdate, updateGameSchema } from "./form/update-schemas";

export async function createGame(owner: Owner, input: CreateGameInput) {
  return change(owner, CreateGameDocument, { input });
}

export async function logGame(owner: Owner, input: LogGameInput) {
  return change(owner, LogGameDocument, { input });
}

export async function updateGame(owner: Owner, input: GameUpdate) {
  const outcome = await change(owner, UpdateGameDocument, {
    input: updateGameSchema.parse(input),
  });
  if (outcome.kind === "worked") refresh();
  return outcome;
}

export async function deleteGame(owner: Owner, id: string) {
  return change(owner, DeleteGameDocument, { input: { id } });
}

export async function startGame(owner: Owner, id: string) {
  const outcome = await change(owner, StartGameDocument, { input: { id } });
  if (outcome.kind === "worked") refresh();
  return outcome;
}

export async function endGame(owner: Owner, id: string) {
  const outcome = await change(owner, EndGameDocument, { input: { id } });
  if (outcome.kind === "worked") refresh();
  return outcome;
}

export async function cancelGame(owner: Owner, input: CancelGameInput) {
  const outcome = await change(owner, CancelGameDocument, { input });
  if (outcome.kind === "worked") refresh();
  return outcome;
}

export async function resumeGame(owner: Owner, gameId: string) {
  const outcome = await change(owner, ResumeGameDocument, { input: { gameId } });
  if (outcome.kind === "worked") refresh();
  return outcome;
}

export async function finalizeGameResults(owner: Owner, id: string) {
  const outcome = await change(owner, FinalizeGameResultsDocument, { input: { id } });
  if (outcome.kind === "worked") refresh();
  return outcome;
}

export async function unfinalizeGameResults(owner: Owner, id: string) {
  const outcome = await change(owner, UnfinalizeGameResultsDocument, { input: { id } });
  if (outcome.kind === "worked") refresh();
  return outcome;
}

export async function addGameEditor(owner: Owner, gameId: string, userId: string) {
  return change(owner, AddGameEditorDocument, { input: { gameId, userId } });
}

export async function removeGameEditor(owner: Owner, gameId: string, userId: string) {
  return change(owner, RemoveGameEditorDocument, { input: { gameId, userId } });
}

export async function transferGameOwnership(owner: Owner, gameId: string, userId: string) {
  const outcome = await change(owner, TransferGameOwnershipDocument, { input: { gameId, userId } });
  if (outcome.kind === "worked") refresh();
  return outcome;
}

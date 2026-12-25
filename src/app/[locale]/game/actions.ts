"use server";

import type { GameMemberFragment } from "@/components/game/manage-editors-dialog.generated";
import type { CreateGameInput } from "@/graphql/inputs.generated";
import type { Edge, ForwardPageInfo } from "@/lib/graphql-connection";
import { change, type Owner } from "@/lib/graphql/change";
import { authRequest } from "@/lib/graphql/request";
import type { GameMediaFragment } from "@/graphql/game-media.generated";
import { refresh } from "next/cache";
import {
  AddGameEditorDocument,
  GameMembersDocument,
  RemoveGameEditorDocument,
  TransferGameOwnershipDocument,
} from "./game-editors.generated";
import {
  CreateGameDocument,
  DeleteGameDocument,
  EndGameDocument,
  FinalizeGameResultsDocument,
  StartGameDocument,
  UnfinalizeGameResultsDocument,
  UpdateGameDocument,
} from "./game-lifecycle.generated";
import { MoreGameMediaDocument } from "./game-media.generated";
import { type GameUpdate, updateGameSchema } from "./update-schemas";

export async function createGame(owner: Owner, input: CreateGameInput) {
  return change(owner, CreateGameDocument, { input });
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

export async function loadGameMembers(gameId: string): Promise<{
  members: Edge<GameMemberFragment>[];
} | null> {
  try {
    const { data } = await authRequest(GameMembersDocument, { gameId });
    return data?.game ? { members: data.game.members.edges } : null;
  } catch (error) {
    console.error("Failed to load game members:", error);
    return null;
  }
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

export async function loadGameMedia(
  gameId: string,
  first: number,
  after?: string,
): Promise<{ edges: Edge<GameMediaFragment>[]; pageInfo: ForwardPageInfo } | null> {
  try {
    const { data } = await authRequest(MoreGameMediaDocument, { gameId, first, after });
    if (!data?.game) return null;

    return data.game.media;
  } catch (error) {
    console.error("Failed to load game media:", error);
    return null;
  }
}

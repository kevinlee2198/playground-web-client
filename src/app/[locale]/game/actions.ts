"use server";

import type { GameMemberFragment } from "@/components/game/manage-editors-dialog.generated";
import type { CreateGameInput } from "@/graphql/inputs.generated";
import type { Edge, ForwardPageInfo } from "@/lib/graphql-connection";
import { change, type Owner } from "@/lib/graphql/change";
import { authRequest } from "@/lib/graphql/request";
import {
  actionFailure,
  mutationResult,
  unexpectedFailure,
} from "@/lib/graphql/result";
import type { GameMediaFragment } from "@/graphql/game-media.generated";
import { refresh, revalidatePath } from "next/cache";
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

interface GameActionResult {
  success: boolean;
  gameId?: string;
  errorType?: string;
  message?: string;
}

export async function createGame(
  input: CreateGameInput,
): Promise<GameActionResult> {
  try {
    const result = mutationResult(
      await authRequest(CreateGameDocument, { input }),
      "createGame",
      "CreateGameResponse",
    );
    if (!result.success) return actionFailure(result);

    revalidatePath("/[locale]/games", "page");
    return { success: true, gameId: result.data.game.id };
  } catch (error) {
    console.error("Failed to create game:", error);
    return unexpectedFailure("Failed to create game");
  }
}

export async function updateGame(
  input: GameUpdate,
): Promise<GameActionResult> {
  try {
    const result = mutationResult(
      await authRequest(UpdateGameDocument, {
        input: updateGameSchema.parse(input),
      }),
      "updateGame",
      "UpdateGameResponse",
    );
    if (!result.success) return actionFailure(result);

    revalidatePath("/[locale]/game/[id]", "page");
    return { success: true, gameId: input.id };
  } catch (error) {
    console.error("Failed to update game:", error);
    return unexpectedFailure("Failed to update game");
  }
}

export async function deleteGame(gameId: string): Promise<GameActionResult> {
  try {
    const result = mutationResult(
      await authRequest(DeleteGameDocument, { input: { id: gameId } }),
      "deleteGame",
      "DeleteGameResponse",
    );
    if (!result.success) return actionFailure(result);

    revalidatePath("/[locale]/games", "page");
    return { success: true };
  } catch (error) {
    console.error("Failed to delete game:", error);
    return unexpectedFailure("Failed to delete game");
  }
}

export async function startGame(
  gameId: string,
  startDate?: string,
): Promise<GameActionResult> {
  try {
    const result = mutationResult(
      await authRequest(StartGameDocument, { input: { id: gameId, startDate } }),
      "startGame",
      "StartGameResponse",
    );
    if (!result.success) return actionFailure(result);

    revalidatePath("/[locale]/game/[id]", "page");
    return { success: true, gameId };
  } catch (error) {
    console.error("Failed to start game:", error);
    return unexpectedFailure("Failed to start game");
  }
}

export async function endGame(owner: Owner, id: string) {
  const outcome = await change(owner, EndGameDocument, { input: { id } });
  if (outcome.kind === "worked") refresh();
  return outcome;
}

export async function finalizeGameResults(
  gameId: string,
): Promise<GameActionResult> {
  try {
    const result = mutationResult(
      await authRequest(FinalizeGameResultsDocument, { input: { id: gameId } }),
      "finalizeGameResults",
      "FinalizeGameResultsResponse",
    );
    if (!result.success) return actionFailure(result);

    revalidatePath("/[locale]/game/[id]", "page");
    return { success: true, gameId };
  } catch (error) {
    console.error("Failed to finalize game results:", error);
    return unexpectedFailure("Failed to confirm game results");
  }
}

export async function unfinalizeGameResults(
  gameId: string,
): Promise<GameActionResult> {
  try {
    const result = mutationResult(
      await authRequest(UnfinalizeGameResultsDocument, { input: { id: gameId } }),
      "unfinalizeGameResults",
      "UnfinalizeGameResultsResponse",
    );
    if (!result.success) return actionFailure(result);

    revalidatePath("/[locale]/game/[id]", "page");
    return { success: true, gameId };
  } catch (error) {
    console.error("Failed to unfinalize game results:", error);
    return unexpectedFailure("Failed to reopen game results");
  }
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
  const outcome = await change(owner, AddGameEditorDocument, { input: { gameId, userId } });
  if (outcome.kind === "worked") refresh();
  return outcome;
}

export async function removeGameEditor(owner: Owner, gameId: string, userId: string) {
  const outcome = await change(owner, RemoveGameEditorDocument, { input: { gameId, userId } });
  if (outcome.kind === "worked") refresh();
  return outcome;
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

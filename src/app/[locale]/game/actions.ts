"use server";

import type { GameMemberFragment } from "@/components/game/manage-editors-dialog.generated";
import type { GameListFragment } from "@/graphql/game-list.generated";
import type { CreateGameInput, GameFilterInput } from "@/graphql/inputs.generated";
import { normalizeGameMediaEdges } from "@/lib/game-media";
import type { Edge, ForwardPageInfo } from "@/lib/graphql-connection";
import { authRequest } from "@/lib/graphql/request";
import {
  actionFailure,
  mutationResult,
  unexpectedFailure,
} from "@/lib/graphql/result";
import type { GameSortParams } from "@/lib/types/game";
import type { GameMediaNode } from "@/lib/types/game-media";
import { revalidatePath } from "next/cache";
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
import { MoreGamesDocument } from "./more-games.generated";
import { type GameUpdate, updateGameSchema } from "./update-schemas";

interface GameActionResult {
  success: boolean;
  gameId?: string;
  errorType?: string;
  message?: string;
}

interface GameMemberActionResult {
  success: boolean;
  gameMember?: GameMemberFragment;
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

export async function endGame(
  gameId: string,
  endDate?: string,
): Promise<GameActionResult> {
  try {
    const result = mutationResult(
      await authRequest(EndGameDocument, { input: { id: gameId, endDate } }),
      "endGame",
      "EndGameResponse",
    );
    if (!result.success) return actionFailure(result);

    revalidatePath("/[locale]/game/[id]", "page");
    return { success: true, gameId };
  } catch (error) {
    console.error("Failed to end game:", error);
    return unexpectedFailure("Failed to end game");
  }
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
    return unexpectedFailure("Failed to finalize game results");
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
    return unexpectedFailure("Failed to unfinalize game results");
  }
}

export async function loadMoreGames(
  filters: GameFilterInput,
  sort: GameSortParams,
  after: string,
): Promise<GameListFragment | null> {
  try {
    const { data } = await authRequest(MoreGamesDocument, {
      input: filters,
      sort: [sort],
      after,
    });
    return data?.games ?? null;
  } catch (error) {
    console.error("Failed to load more games:", error);
    return null;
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

export async function addGameEditor(
  gameId: string,
  userId: string,
): Promise<GameMemberActionResult> {
  try {
    const result = mutationResult(
      await authRequest(AddGameEditorDocument, { input: { gameId, userId } }),
      "addGameEditor",
      "AddGameEditorResponse",
    );
    if (!result.success) return actionFailure(result);

    revalidatePath("/[locale]/game/[id]", "page");
    return { success: true, gameMember: result.data.gameMember };
  } catch (error) {
    console.error("Failed to add game editor:", error);
    return unexpectedFailure("Failed to add editor");
  }
}

export async function removeGameEditor(
  gameId: string,
  userId: string,
): Promise<GameActionResult> {
  try {
    const result = mutationResult(
      await authRequest(RemoveGameEditorDocument, { input: { gameId, userId } }),
      "removeGameEditor",
      "RemoveGameEditorResponse",
    );
    if (!result.success) return actionFailure(result);

    revalidatePath("/[locale]/game/[id]", "page");
    return { success: true };
  } catch (error) {
    console.error("Failed to remove game editor:", error);
    return unexpectedFailure("Failed to remove editor");
  }
}

export async function transferGameOwnership(
  gameId: string,
  userId: string,
): Promise<GameMemberActionResult> {
  try {
    const result = mutationResult(
      await authRequest(TransferGameOwnershipDocument, { input: { gameId, userId } }),
      "transferGameOwnership",
      "TransferGameOwnershipResponse",
    );
    if (!result.success) return actionFailure(result);

    revalidatePath("/[locale]/game/[id]", "page");
    return { success: true, gameMember: result.data.gameMember };
  } catch (error) {
    console.error("Failed to transfer game ownership:", error);
    return unexpectedFailure("Failed to transfer ownership");
  }
}

export async function loadGameMedia(
  gameId: string,
  first: number,
  after?: string,
): Promise<{ edges: Edge<GameMediaNode>[]; pageInfo: ForwardPageInfo } | null> {
  try {
    const { data } = await authRequest(MoreGameMediaDocument, { gameId, first, after });
    if (!data?.game) return null;

    const { edges, pageInfo } = data.game.media;
    return { edges: normalizeGameMediaEdges(edges), pageInfo };
  } catch (error) {
    console.error("Failed to load game media:", error);
    return null;
  }
}

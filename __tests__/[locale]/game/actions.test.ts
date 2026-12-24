import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/graphql/access-token", () => import("../../helpers/accepted-token"));
vi.mock("@/lib/env", () => ({ env: { API_SERVER_URL: "http://backend" } }));
vi.mock("next/cache", () => ({ refresh: vi.fn(), revalidatePath: vi.fn() }));

import { refresh, revalidatePath } from "next/cache";
import {
  addGameEditor,
  createGame,
  deleteGame,
  endGame,
  finalizeGameResults,
  loadGameMedia,
  loadGameMembers,
  removeGameEditor,
  startGame,
  transferGameOwnership,
  unfinalizeGameResults,
  updateGame,
} from "@/app/[locale]/game/actions";
import {
  AddGameEditorDocument,
  GameMembersDocument,
  RemoveGameEditorDocument,
  TransferGameOwnershipDocument,
} from "@/app/[locale]/game/game-editors.generated";
import {
  CreateGameDocument,
  DeleteGameDocument,
  EndGameDocument,
  FinalizeGameResultsDocument,
  StartGameDocument,
  UnfinalizeGameResultsDocument,
  UpdateGameDocument,
} from "@/app/[locale]/game/game-lifecycle.generated";
import { MoreGameMediaDocument } from "@/app/[locale]/game/game-media.generated";
import type { GameMemberFragment } from "@/components/game/manage-editors-dialog.generated";
import {
  BasketballFormat,
  GameRole,
  GameVisibility,
  StatEntryMode,
} from "@/graphql/enums.generated";
import type {
  CreateGameInput,
  UpdateGameInput,
} from "@/graphql/inputs.generated";
import { readToken } from "@/lib/graphql/access-token";
import {
  answerWith,
  describeMutation,
  failRequest,
  sentRequests,
  signedIn,
  stubBackend,
} from "../../helpers/game-action";

const game = { id: "7" };
const START = "2026-03-10T19:00:00.000Z";

const editor: GameMemberFragment = {
  id: "m1",
  user: {
    __typename: "User",
    id: "10",
    firstName: "Bob",
    lastName: "Jones",
    displayName: "Bob J",
    username: "bob",
  },
  role: GameRole.EDITOR,
};

stubBackend();

const newGame: CreateGameInput = {
  basketball: {
    startDate: START,
    metadata: { format: BasketballFormat.FIVE_ON_FIVE, periods: 4 },
    location: {
      address: { city: "Boston", country: "USA" },
      coordinates: { latitude: 42.36, longitude: -71.06 },
    },
  },
};

describeMutation("createGame", {
  call: () => createGame(newGame),
  document: CreateGameDocument,
  answer: { createGame: { __typename: "CreateGameResponse", game } },
  input: newGame,
  result: { success: true, gameId: "7" },
  path: "/[locale]/games",
  failure: "Failed to create game",
});

describeMutation("updateGame", {
  call: () => updateGame({ id: "7", startDate: START }),
  document: UpdateGameDocument,
  answer: { updateGame: { __typename: "UpdateGameResponse", game } },
  input: { id: "7", startDate: START },
  result: { success: true, gameId: "7" },
  failure: "Failed to update game",
});

describe("updateGame's input", () => {
  async function sentInput(input: UpdateGameInput) {
    answerWith({
      data: { updateGame: { __typename: "UpdateGameResponse", game } },
    });
    const result = await updateGame(input as Parameters<typeof updateGame>[0]);
    return { result, input: sentRequests()[0]?.variables.input };
  }

  it("refuses to clear the start date, and sends nothing", async () => {
    const { result } = await sentInput({ id: "7", startDate: null });

    expect(result).toEqual({
      success: false,
      errorType: "UNEXPECTED_ERROR",
      message: "Failed to update game",
    });
    expect(sentRequests()).toEqual([]);
  });

  it("leaves out what is undefined", async () => {
    const { input } = await sentInput({
      id: "7",
      startDate: undefined,
      description: undefined,
      location: undefined,
      metadata: undefined,
      visibility: undefined,
      statEntryMode: undefined,
    });

    expect(input).toStrictEqual({ id: "7" });
  });

  it("sends null for what may be cleared", async () => {
    const cleared = {
      id: "7",
      description: null,
      location: null,
      metadata: null,
      visibility: null,
      statEntryMode: null,
    };

    expect((await sentInput(cleared)).input).toStrictEqual(cleared);
  });

  it.each<[string, UpdateGameInput["metadata"]]>([
    ["baseball", { baseball: { innings: 7 } }],
    ["basketball", { basketball: { format: "THREE_ON_THREE", periods: 2 } }],
    ["tennis", { tennis: { format: "DOUBLES", bestOf: 5, tiebreakFinalSet: false } }],
    ["football", { football: { format: "FLAG_FOOTBALL", periods: null } }],
    [
      "pickleball",
      {
        pickleball: {
          format: "SINGLES",
          bestOf: 3,
          pointsPerGame: 15,
          winByTwo: true,
          scoringType: "RALLY",
        },
      },
    ],
    [
      "volleyball",
      {
        volleyball: {
          format: "INDOOR",
          bestOf: 5,
          pointsPerSet: 25,
          pointsPerFinalSet: 15,
          winByTwo: true,
        },
      },
    ],
  ])("sends every value of a %s game", async (_sport, metadata) => {
    const everything: UpdateGameInput = {
      id: "7",
      startDate: START,
      description: "Bring water",
      location: {
        name: "Court 1",
        address: {
          street: "1 Main St",
          city: "Boston",
          state: null,
          postalCode: "02108",
          country: "USA",
        },
        coordinates: { latitude: 42.36, longitude: -71.06 },
      },
      metadata,
      visibility: GameVisibility.PRIVATE,
      statEntryMode: StatEntryMode.MANAGER_ONLY,
    };

    expect((await sentInput(everything)).input).toStrictEqual(everything);
  });

  it("refuses a number that arrives as text", async () => {
    await sentInput({
      id: "7",
      metadata: { baseball: { innings: "7" as unknown as number } },
    });

    expect(sentRequests()).toEqual([]);
  });
});

describeMutation("deleteGame", {
  call: () => deleteGame("7"),
  document: DeleteGameDocument,
  answer: { deleteGame: { __typename: "DeleteGameResponse", id: "7" } },
  input: { id: "7" },
  result: { success: true },
  path: "/[locale]/games",
  failure: "Failed to delete game",
});

describeMutation("startGame", {
  call: () => startGame("7"),
  document: StartGameDocument,
  answer: { startGame: { __typename: "StartGameResponse", game } },
  input: { id: "7" },
  result: { success: true, gameId: "7" },
  failure: "Failed to start game",
});

describeMutation("startGame with a date", {
  call: () => startGame("7", START),
  document: StartGameDocument,
  answer: { startGame: { __typename: "StartGameResponse", game } },
  input: { id: "7", startDate: START },
  result: { success: true, gameId: "7" },
  failure: "Failed to start game",
});

describe("endGame", () => {
  it("sends its document and the game, and refreshes the page", async () => {
    const endGameResponse = { __typename: "EndGameResponse" };
    answerWith({ data: { endGame: endGameResponse } });

    expect(await endGame("subject", "7")).toStrictEqual({ kind: "worked", data: endGameResponse });

    expect(sentRequests()).toEqual([
      expect.objectContaining({
        query: EndGameDocument,
        variables: { input: { id: "7" } },
        headers: expect.objectContaining(signedIn),
      }),
    ]);
    expect(refresh).toHaveBeenCalledOnce();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("refreshes the page once when it is refused", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const error = { __typename: "RefusedError", reference: "reference-1" };
    answerWith({ data: { endGame: error } });

    expect(await endGame("subject", "7")).toStrictEqual({ kind: "refused", error });
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("leaves the page alone when the request fails", async () => {
    failRequest();

    expect(await endGame("subject", "7")).toStrictEqual({ kind: "failed" });
    expect(refresh).not.toHaveBeenCalled();
  });
});

describeMutation("finalizeGameResults", {
  call: () => finalizeGameResults("7"),
  document: FinalizeGameResultsDocument,
  answer: {
    finalizeGameResults: { __typename: "FinalizeGameResultsResponse", game },
  },
  input: { id: "7" },
  result: { success: true, gameId: "7" },
  failure: "Failed to finalize game results",
});

describeMutation("unfinalizeGameResults", {
  call: () => unfinalizeGameResults("7"),
  document: UnfinalizeGameResultsDocument,
  answer: {
    unfinalizeGameResults: { __typename: "UnfinalizeGameResultsResponse", game },
  },
  input: { id: "7" },
  result: { success: true, gameId: "7" },
  failure: "Failed to unfinalize game results",
});

describeMutation("addGameEditor", {
  call: () => addGameEditor("7", "10"),
  document: AddGameEditorDocument,
  answer: {
    addGameEditor: { __typename: "AddGameEditorResponse", gameMember: editor },
  },
  input: { gameId: "7", userId: "10" },
  result: { success: true, gameMember: editor },
  failure: "Failed to add editor",
});

describeMutation("removeGameEditor", {
  call: () => removeGameEditor("7", "10"),
  document: RemoveGameEditorDocument,
  answer: {
    removeGameEditor: { __typename: "RemoveGameEditorResponse", id: "m1" },
  },
  input: { gameId: "7", userId: "10" },
  result: { success: true },
  failure: "Failed to remove editor",
});

describeMutation("transferGameOwnership", {
  call: () => transferGameOwnership("7", "10"),
  document: TransferGameOwnershipDocument,
  answer: {
    transferGameOwnership: {
      __typename: "TransferGameOwnershipResponse",
      gameMember: editor,
    },
  },
  input: { gameId: "7", userId: "10" },
  result: { success: true, gameMember: editor },
  failure: "Failed to transfer ownership",
});

describe("loadGameMembers", () => {
  const edges = [{ cursor: "c1", node: editor }];
  const data = { game: { members: { edges } } };

  it("asks for the members of the game", async () => {
    answerWith({ data });

    expect(await loadGameMembers("7")).toEqual({ members: edges });
    expect(sentRequests()).toMatchObject([
      {
        query: GameMembersDocument,
        variables: { gameId: "7" },
        headers: signedIn,
      },
    ]);
  });

  it("returns the members when errors came with them", async () => {
    answerWith({ data, errors: [{ message: "part of it failed" }] });

    expect(await loadGameMembers("7")).toEqual({ members: edges });
  });

  it.each([{ data: { game: null } }, { data: null }])(
    "is a failure, not an empty list, for %j",
    async (answer) => {
      answerWith({ ...answer, errors: [{ message: "failed" }] });

      expect(await loadGameMembers("7")).toBeNull();
    },
  );

  it("returns null when the request fails", async () => {
    failRequest();

    expect(await loadGameMembers("7")).toBeNull();
  });
});

describe("loadGameMedia", () => {
  const video = {
    __typename: "VideoMedia",
    id: "v1",
    source: "YOUTUBE",
    url: "https://example.com/v1",
    thumbnailUrl: null,
    title: "Final minutes",
    embedUrl: "https://example.com/embed/v1",
    addedBy: { id: "10" },
  };
  const pageInfo = { hasNextPage: true, endCursor: "c1" };
  const media = { edges: [{ cursor: "c1", node: video }], pageInfo };
  const data = { game: { media } };

  it("asks for the page after the cursor", async () => {
    answerWith({ data });

    expect(await loadGameMedia("7", 12, "c0")).toEqual(media);

    expect(sentRequests()).toMatchObject([
      {
        query: MoreGameMediaDocument,
        headers: signedIn,
      },
    ]);
    expect(sentRequests()[0].variables).toEqual({
      gameId: "7",
      first: 12,
      after: "c0",
    });
  });

  it("leaves the cursor out of the first page", async () => {
    answerWith({ data });

    await loadGameMedia("7", 12);

    expect(sentRequests()[0].variables).toEqual({ gameId: "7", first: 12 });
  });

  it("sends a signed-out visitor's request with the same document and no token", async () => {
    vi.mocked(readToken).mockResolvedValueOnce({ kind: "noSession" });
    answerWith({ data });

    expect(await loadGameMedia("7", 12, "c0")).toEqual(media);

    const [{ headers, query }] = sentRequests();
    expect(query).toBe(MoreGameMediaDocument);
    expect(headers).not.toHaveProperty("Authorization");
  });

  it("returns the media when errors came with them", async () => {
    answerWith({ data, errors: [{ message: "part of it failed" }] });

    expect(await loadGameMedia("7", 12)).toEqual(media);
  });

  it.each([{ data: { game: null } }, { data: null }])(
    "returns null for %j",
    async (answer) => {
      answerWith({ ...answer, errors: [{ message: "failed" }] });

      expect(await loadGameMedia("7", 12)).toBeNull();
    },
  );

  it("returns null when the request fails", async () => {
    failRequest();

    expect(await loadGameMedia("7", 12)).toBeNull();
  });
});

import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/graphql/access-token", () => import("../../helpers/accepted-token"));
vi.mock("@/lib/env", () => ({ env: { API_SERVER_URL: "http://backend" } }));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));

import {
  addGameEditor,
  createGame,
  deleteGame,
  endGame,
  finalizeGameResults,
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
import {
  answerWith,
  describeChange,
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
    requestId: "request-1",
    startDate: START,
    metadata: { format: BasketballFormat.FIVE_ON_FIVE, periods: 4 },
    location: {
      address: { city: "Boston", country: "USA" },
      coordinates: { latitude: 42.36, longitude: -71.06 },
    },
  },
};

describeChange("createGame", {
  call: (owner) => createGame(owner, newGame),
  document: CreateGameDocument,
  answer: { createGame: { __typename: "CreateGameResponse", game } },
  input: newGame,
  refreshes: false,
});

describeChange("updateGame", {
  call: (owner) => updateGame(owner, { id: "7", startDate: START }),
  document: UpdateGameDocument,
  answer: { updateGame: { __typename: "UpdateGameResponse" } },
  input: { id: "7", startDate: START },
  checksInput: true,
});

describe("updateGame's input", () => {
  async function sentInput(input: UpdateGameInput) {
    answerWith({ data: { updateGame: { __typename: "UpdateGameResponse" } } });
    await updateGame("subject", input as Parameters<typeof updateGame>[1]);
    return sentRequests()[0].variables.input;
  }

  it.each(["startDate", "metadata", "visibility", "statEntryMode"])(
    "refuses to clear the %s, and sends nothing",
    async (name) => {
      await expect(sentInput({ id: "7", [name]: null })).rejects.toThrow();

      expect(sentRequests()).toEqual([]);
    },
  );

  it("leaves out what is undefined", async () => {
    const input = await sentInput({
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
    };

    expect(await sentInput(cleared)).toStrictEqual(cleared);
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

    expect(await sentInput(everything)).toStrictEqual(everything);
  });

  it("refuses a number that arrives as text", async () => {
    await expect(
      sentInput({
        id: "7",
        metadata: { baseball: { innings: "7" as unknown as number } },
      }),
    ).rejects.toThrow();

    expect(sentRequests()).toEqual([]);
  });
});

describeChange("deleteGame", {
  call: (owner) => deleteGame(owner, "7"),
  document: DeleteGameDocument,
  answer: { deleteGame: { __typename: "DeleteGameResponse" } },
  input: { id: "7" },
  refreshes: false,
});

describeChange("startGame", {
  call: (owner) => startGame(owner, "7"),
  document: StartGameDocument,
  answer: { startGame: { __typename: "StartGameResponse" } },
  input: { id: "7" },
});

describeChange("endGame", {
  call: (owner) => endGame(owner, "7"),
  document: EndGameDocument,
  answer: { endGame: { __typename: "EndGameResponse" } },
  input: { id: "7" },
});

describeChange("finalizeGameResults", {
  call: (owner) => finalizeGameResults(owner, "7"),
  document: FinalizeGameResultsDocument,
  answer: { finalizeGameResults: { __typename: "FinalizeGameResultsResponse" } },
  input: { id: "7" },
});

describeChange("unfinalizeGameResults", {
  call: (owner) => unfinalizeGameResults(owner, "7"),
  document: UnfinalizeGameResultsDocument,
  answer: { unfinalizeGameResults: { __typename: "UnfinalizeGameResultsResponse" } },
  input: { id: "7" },
});

describeChange("addGameEditor", {
  call: (owner) => addGameEditor(owner, "7", "10"),
  document: AddGameEditorDocument,
  answer: {
    addGameEditor: { __typename: "AddGameEditorResponse", gameMember: editor },
  },
  input: { gameId: "7", userId: "10" },
  refreshes: false,
});

describeChange("removeGameEditor", {
  call: (owner) => removeGameEditor(owner, "7", "10"),
  document: RemoveGameEditorDocument,
  answer: { removeGameEditor: { __typename: "RemoveGameEditorResponse" } },
  input: { gameId: "7", userId: "10" },
  refreshes: false,
});

describeChange("transferGameOwnership", {
  call: (owner) => transferGameOwnership(owner, "7", "10"),
  document: TransferGameOwnershipDocument,
  answer: { transferGameOwnership: { __typename: "TransferGameOwnershipResponse" } },
  input: { gameId: "7", userId: "10" },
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

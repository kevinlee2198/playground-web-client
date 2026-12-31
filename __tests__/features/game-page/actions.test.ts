import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/graphql/access-token", () => import("../../helpers/accepted-token"));
vi.mock("@/lib/env", () => ({ env: { API_SERVER_URL: "http://backend" } }));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));

import {
  addGameEditor,
  cancelGame,
  createGame,
  deleteGame,
  endGame,
  finalizeGameResults,
  logGame,
  removeGameEditor,
  resumeGame,
  startGame,
  transferGameOwnership,
  unfinalizeGameResults,
  updateGame,
} from "@/features/game-page/actions";
import {
  AddGameEditorDocument,
  RemoveGameEditorDocument,
  TransferGameOwnershipDocument,
} from "@/features/game-page/game-editors.generated";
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
} from "@/features/game-page/game-lifecycle.generated";
import type { GameMemberFragment } from "@/features/game-page/manage-editors-dialog.generated";
import {
  BasketballFormat,
  GameRole,
  GameVisibility,
  SportType,
  StatEntryMode,
} from "@/graphql/enums.generated";
import type {
  CreateGameInput,
  GameMetadataInput,
  LogGameInput,
  PlaceInput,
  UpdateGameInput,
} from "@/graphql/inputs.generated";
import { getFormats } from "@/lib/constants";
import {
  answerWith,
  describeChange,
  sentRequests,
  stubBackend,
} from "../../helpers/game-action";

const game = { id: "7" };
const START = "2026-03-10T19:00";

const editor: GameMemberFragment = {
  id: "m1",
  user: {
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
  requestId: "request-1",
  localStart: START,
  timeZone: "America/New_York",
  sport: { basketball: { format: BasketballFormat.FIVE_ON_FIVE, periods: 4 } },
  place: {
    own: {
      address: { city: "Boston", country: "USA" },
      coordinates: { latitude: 42.36, longitude: -71.06 },
    },
  },
  court: "Court 3",
};

describeChange("createGame", {
  call: (owner) => createGame(owner, newGame),
  document: CreateGameDocument,
  answer: { createGame: { __typename: "CreateGameResponse", game } },
  input: newGame,
  refreshes: false,
  checksInput: true,
});

const playedGame: LogGameInput = {
  requestId: "request-1",
  sport: { basketball: { format: BasketballFormat.FIVE_ON_FIVE } },
  start: { date: "2026-03-10", timeZone: "America/New_York" },
  sides: [
    { athletes: [{ userId: "10" }], score: { points: 21 } },
    { name: "Reds", athletes: [{ newGuestName: "Jamie" }], score: { points: 18 } },
  ],
  visibility: GameVisibility.LINK,
};

describeChange("logGame", {
  call: (owner) => logGame(owner, playedGame),
  document: LogGameDocument,
  answer: {
    logGame: { __typename: "LogGameResponse", game: { ...game, shareToken: "share-token" } },
  },
  input: playedGame,
  refreshes: false,
  checksInput: true,
});

describeChange("updateGame", {
  call: (owner) => updateGame(owner, { id: "7", localStart: START }),
  document: UpdateGameDocument,
  answer: { updateGame: { __typename: "UpdateGameResponse" } },
  input: { id: "7", localStart: START },
  checksInput: true,
});

describe("updateGame's input", () => {
  async function sentInput(input: UpdateGameInput) {
    answerWith({ data: { updateGame: { __typename: "UpdateGameResponse" } } });
    await updateGame("subject", input as Parameters<typeof updateGame>[1]);
    return sentRequests()[0].variables.input;
  }

  it.each(["localStart", "metadata", "visibility", "statEntryMode"])(
    "refuses to clear the %s, and sends nothing",
    async (name) => {
      await expect(sentInput({ id: "7", [name]: null })).rejects.toThrow();

      expect(sentRequests()).toEqual([]);
    },
  );

  it("leaves out what is undefined", async () => {
    const input = await sentInput({
      id: "7",
      localStart: undefined,
      description: undefined,
      place: undefined,
      court: undefined,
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
      place: null,
      court: null,
      groupId: null,
    };

    expect(await sentInput(cleared)).toStrictEqual(cleared);
  });

  const METADATA: {
    [Sport in Lowercase<SportType>]: {
      [Key in Sport]: Required<NonNullable<GameMetadataInput[Key]>>;
    };
  } = {
    baseball: { baseball: { innings: 7 } },
    basketball: { basketball: { periods: 2 } },
    tennis: { tennis: { bestOf: 5, tiebreakFinalSet: false } },
    football: { football: { periods: null } },
    pickleball: {
      pickleball: {
        bestOf: 3,
        pointsPerGame: 15,
        winByTwo: true,
        scoringType: "RALLY",
      },
    },
    volleyball: {
      volleyball: {
        bestOf: 5,
        pointsPerSet: 25,
        pointsPerFinalSet: 15,
        winByTwo: true,
      },
    },
    soccer: { soccer: { periods: 2, minutesPerPeriod: 25 } },
  };

  it.each(Object.entries(METADATA))("sends every value of a %s game", async (_sport, metadata) => {
    const everything: UpdateGameInput = {
      id: "7",
      localStart: START,
      description: "Bring water",
      place: {
        own: {
          name: "Boston Common",
          address: {
            street: "1 Main St",
            city: "Boston",
            state: null,
            postalCode: "02108",
            country: "USA",
          },
          coordinates: { latitude: 42.36, longitude: -71.06 },
        },
      },
      court: "Court 3",
      metadata,
      visibility: GameVisibility.PRIVATE,
      statEntryMode: StatEntryMode.MANAGER_ONLY,
    };

    expect(await sentInput(everything)).toStrictEqual(everything);
  });

  it.each<PlaceInput>([
    { venueId: "7" },
    { map: { mapPlaceId: "map-1", place: { name: "Boston Common" } } },
  ])("sends the place %j", async (place) => {
    expect(await sentInput({ id: "7", place })).toStrictEqual({ id: "7", place });
  });

  it.each(Object.values(SportType))(
    "refuses a format for a %s game, and sends nothing",
    async (sport) => {
      const metadata = { [sport.toLowerCase()]: { format: getFormats(sport)[0] ?? "NINE" } };
      await expect(
        sentInput({ id: "7", metadata: metadata as unknown as UpdateGameInput["metadata"] }),
      ).rejects.toThrow("format");

      expect(sentRequests()).toEqual([]);
    },
  );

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

describeChange("cancelGame", {
  call: (owner) => cancelGame(owner, { gameId: "7", note: "The field is under water" }),
  document: CancelGameDocument,
  answer: { cancelGame: { __typename: "CancelGameResponse" } },
  input: { gameId: "7", note: "The field is under water" },
});

describeChange("resumeGame", {
  call: (owner) => resumeGame(owner, "7"),
  document: ResumeGameDocument,
  answer: { resumeGame: { __typename: "ResumeGameResponse" } },
  input: { gameId: "7" },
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

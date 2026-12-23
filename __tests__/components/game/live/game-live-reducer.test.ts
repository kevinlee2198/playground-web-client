import { describe, expect, it } from "vitest";
import {
  gameLiveReducer,
  type LiveGameState,
} from "@/components/game/live/game-live-reducer";
import {
  GameInvitationStatus,
  GameRole,
  GameStatus,
  GameVisibility,
  SportType,
  StatEntryMode,
} from "@/graphql/enums.generated";
import { SportFormat } from "@/lib/constants";
import type { GameDetailFragment } from "@/components/game/live/game-detail-client.generated";
import type { GameLiveFragment, GameParticipantFragment, GameParticipant_TeamInstance_Fragment } from "@/graphql/game.generated";
import { gameViewerCan } from "../../../helpers/game-viewer-can";
import { plannedGameFields } from "../../../helpers/planned-game-fields";

function makeEventGame(overrides: Partial<GameLiveFragment> = {}): GameLiveFragment {
  return {
    id: "1",
    gameStatus: GameStatus.SCHEDULED,
    viewerGameRole: null,
    visibility: GameVisibility.PUBLIC,
    viewerCan: gameViewerCan(),
    participants: { edges: [] },
    metadata: {
      __typename: "BasketballGameMetadata",
      basketballFormat: SportFormat.FIVE_ON_FIVE,
      periods: null,
    },
    ...plannedGameFields,
    ...overrides,
  };
}

function makeGameDetail(overrides: Partial<GameDetailFragment> = {}): GameDetailFragment {
  return {
    id: "1",
    description: "Test game",
    startDate: "2026-03-16T10:00:00Z",
    endDate: null,
    sportType: SportType.BASKETBALL,
    metadata: {
      __typename: "BasketballGameMetadata",
      basketballFormat: SportFormat.FIVE_ON_FIVE,
      periods: null,
    },
    gameStatus: GameStatus.SCHEDULED,
    viewerGameRole: null,
    visibility: GameVisibility.PUBLIC,
    viewerCan: gameViewerCan(),
    viewerInvitation: null,
    statEntryMode: StatEntryMode.OPEN,
    location: null,
    participants: { edges: [] },
    ...plannedGameFields,
    ...overrides,
  };
}

function makeTeamParticipant(id: string, score: number): { node: GameParticipantFragment } {
  const node: GameParticipant_TeamInstance_Fragment = {
    __typename: "TeamInstance",
    id,
    name: `Team ${id}`,
    roster: [],
    guests: [],
    metadata: {
      __typename: "BasketballParticipantMetadata",
      score,
    },
  };
  return { node };
}

function afterEvent(game: GameDetailFragment, live: Partial<GameLiveFragment>) {
  return gameLiveReducer({ game }, { type: "GAME_EVENT", game: makeEventGame(live) }).game;
}

describe("a game that arrives with an event", () => {
  it("replaces what it carries and leaves the rest", () => {
    const game = makeGameDetail({ description: "My special game" });

    const next = afterEvent(game, { gameStatus: GameStatus.IN_PROGRESS });

    expect(next.gameStatus).toBe(GameStatus.IN_PROGRESS);
    expect(next.description).toBe("My special game");
    expect(next.startDate).toBe(game.startDate);
  });

  it("brings scores, participants and the share token", () => {
    const edges = [makeTeamParticipant("10", 15), makeTeamParticipant("20", 12)];
    const game = makeGameDetail({
      scoreRecorded: false,
      shareToken: "AbCdEfGhIjKlMnOpQrStUv",
      participants: { edges: [makeTeamParticipant("10", 0)] },
    });

    const next = afterEvent(game, {
      scoreRecorded: true,
      shareToken: null,
      participants: { edges },
    });

    expect(next.participants.edges).toEqual(edges);
    expect(next.scoreRecorded).toBe(true);
    expect(next.shareToken).toBeNull();
  });

  it("replaces viewerCan as a whole", () => {
    const flags = gameViewerCan({ end: true });

    const next = afterEvent(makeGameDetail({ viewerCan: gameViewerCan({ start: true }) }), {
      viewerCan: flags,
    });

    expect(next.viewerCan).toEqual(flags);
  });

  const updated = makeGameDetail({
    revision: 6,
    description: null,
    startDate: "2026-04-01T10:00:00Z",
    statEntryMode: StatEntryMode.MANAGER_ONLY,
    gameStatus: GameStatus.IN_PROGRESS,
  });

  it("replaces all of it when the event brings the whole game", () => {
    const game = makeGameDetail({
      revision: 5,
      viewerInvitation: {
        id: "i1",
        status: GameInvitationStatus.PENDING,
        inviter: { id: "9", displayName: "Olive" },
      },
    });

    expect(gameLiveReducer({ game }, { type: "GAME_EVENT", game: updated }).game).toEqual(updated);
  });

  it("keeps what only the whole game has, and takes nothing older, from the events after it", () => {
    const older = afterEvent(updated, { revision: 5, gameStatus: GameStatus.SCHEDULED });
    expect(older).toEqual(updated);

    const newer = afterEvent(updated, { revision: 7, gameStatus: GameStatus.COMPLETE });
    expect(newer).toEqual({ ...updated, revision: 7, gameStatus: GameStatus.COMPLETE });
  });

  const live = makeGameDetail({
    gameStatus: GameStatus.IN_PROGRESS,
    visibility: GameVisibility.PRIVATE,
    viewerGameRole: GameRole.OWNER,
    shareToken: "AbCdEfGhIjKlMnOpQrStUv",
    viewerCan: gameViewerCan({ end: true }),
    participants: { edges: [makeTeamParticipant("10", 3)] },
  });

  it.each([
    "id",
    "gameStatus",
    "visibility",
    "viewerCan",
    "metadata",
    "participants",
    "scoreRecorded",
  ] as const)("keeps the %s it has when it is null in the event's game", (part) => {
    expect(afterEvent(live, { [part]: null })[part]).toEqual(live[part]);
  });

  it.each(["viewerGameRole", "shareToken"] as const)(
    "takes a null %s from the event's game, where null has a meaning",
    (part) => {
      expect(afterEvent(live, { [part]: null })[part]).toBeNull();
    },
  );
});

describe("the order of snapshots", () => {
  const state: LiveGameState = {
    game: makeGameDetail({ revision: 10, gameStatus: GameStatus.IN_PROGRESS }),
  };
  const older = { revision: 9, gameStatus: GameStatus.SCHEDULED };

  it("drops an event's game and a whole game of a lower revision", () => {
    expect(gameLiveReducer(state, { type: "GAME_EVENT", game: makeEventGame(older) })).toBe(state);
    expect(gameLiveReducer(state, { type: "SYNC_FROM_SERVER", game: makeGameDetail(older) })).toBe(
      state,
    );
  });

  it.each([10, 11])("applies revision %i over 10", (revision) => {
    const finished = { revision, gameStatus: GameStatus.COMPLETE };
    const whole = makeGameDetail(finished);

    const next = gameLiveReducer(state, { type: "GAME_EVENT", game: makeEventGame(finished) });

    expect(next.game).toMatchObject(finished);
    expect(gameLiveReducer(state, { type: "SYNC_FROM_SERVER", game: whole }).game).toBe(whole);
  });
});

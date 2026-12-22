import type { Edge } from "@/lib/graphql-connection";
import type { GameRole, GameStatus, GameVisibility } from "@/graphql/enums.generated";
import type {
  GameMetadata,
  GameParticipantDetail,
  GameUser,
  GameViewerCan,
  TeamInstanceDetail,
} from "@/lib/types/game";
import type { BasketballStatsNode } from "@/lib/types/stats/basketball";

export interface GameEventGame {
  id: string;
  gameStatus: GameStatus;
  viewerGameRole: GameRole | null;
  viewerCan: GameViewerCan;
  visibility: GameVisibility;
  scoreRecorded: boolean;
  shareToken: string | null;
  participants: {
    edges: Edge<GameParticipantDetail>[];
  };
  metadata: GameMetadata;
}

interface GameEventBase {
  occurredAt: string;
  game: GameEventGame;
}

export interface GameStartedEvent extends GameEventBase {
  __typename: "GameStartedEvent";
}

export interface GameEndedEvent extends GameEventBase {
  __typename: "GameEndedEvent";
}

export interface GameResultsFinalizedEvent extends GameEventBase {
  __typename: "GameResultsFinalizedEvent";
}

export interface GameResultsUnfinalizedEvent extends GameEventBase {
  __typename: "GameResultsUnfinalizedEvent";
}

export interface GameCancelledEvent extends GameEventBase {
  __typename: "GameCancelledEvent";
}

export interface GameResultChangedEvent extends GameEventBase {
  __typename: "GameResultChangedEvent";
}

export interface GameScoreUpdatedEvent extends GameEventBase {
  __typename: "GameScoreUpdatedEvent";
  participant: GameParticipantDetail;
}

export interface GameParticipantAddedEvent extends GameEventBase {
  __typename: "GameParticipantAddedEvent";
  participant: GameParticipantDetail;
}

export interface GameParticipantRemovedEvent extends GameEventBase {
  __typename: "GameParticipantRemovedEvent";
  participantId: string;
}

export interface TeamRosterUpdatedEvent extends GameEventBase {
  __typename: "TeamRosterUpdatedEvent";
  teamInstance: TeamInstanceDetail;
}

export interface BasketballStatsSavedEvent extends GameEventBase {
  __typename: "BasketballStatsSavedEvent";
  basketballStats: BasketballStatsNode<GameUser>[];
}

export type KnownGameEvent =
  | GameStartedEvent
  | GameEndedEvent
  | GameResultsFinalizedEvent
  | GameResultsUnfinalizedEvent
  | GameCancelledEvent
  | GameResultChangedEvent
  | GameScoreUpdatedEvent
  | GameParticipantAddedEvent
  | GameParticipantRemovedEvent
  | TeamRosterUpdatedEvent
  | BasketballStatsSavedEvent;

export type GameEvent =
  | KnownGameEvent
  | (GameEventBase & { __typename: string });

export function isKnownGameEventType(e: GameEvent): e is KnownGameEvent {
  return (
    e.__typename === "GameStartedEvent" ||
    e.__typename === "GameEndedEvent" ||
    e.__typename === "GameResultsFinalizedEvent" ||
    e.__typename === "GameResultsUnfinalizedEvent" ||
    e.__typename === "GameCancelledEvent" ||
    e.__typename === "GameResultChangedEvent" ||
    e.__typename === "GameScoreUpdatedEvent" ||
    e.__typename === "GameParticipantAddedEvent" ||
    e.__typename === "GameParticipantRemovedEvent" ||
    e.__typename === "TeamRosterUpdatedEvent" ||
    e.__typename === "BasketballStatsSavedEvent"
  );
}

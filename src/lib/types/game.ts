import type {
  BasketballFormat,
  FootballFormat,
  GameRole,
  GameSortField,
  GameStatus,
  GameVisibility,
  PickleballFormat,
  PickleballScoringType,
  SortDirection,
  SportType,
  StatEntryMode,
  TennisFormat,
  VolleyballFormat,
} from "@/graphql/enums.generated";
import type {
  GameMetadataFragment,
  GameParticipantFragment,
  GameUser_User_Fragment,
} from "@/graphql/game.generated";
import type { Edge } from "@/lib/graphql-connection";
import type { ViewerGameInvitation } from "@/lib/types/game-invitation";

export interface NearLocationInput {
  latitude: number;
  longitude: number;
  radiusMeters: number;
}

/**
 * Distance is present only when the nearLocation filter was used.
 * Returned in meters.
 */
export type GameEdgeWithDistance = Edge<GameNode> & {
  distance: number | null;
};

export interface HiddenUser {
  __typename: "HiddenUser";
}

export type UserRef = GameUser_User_Fragment;

export function isUserRef<T extends { __typename: string }>(
  member: T | null,
): member is Extract<T, { __typename: "User" }> {
  return member?.__typename === "User";
}

export interface GameMemberUser {
  __typename: "User";
  id: string;
  firstName: string | null;
  lastName: string | null;
  displayName: string;
  username: string;
}

export interface GameMember {
  id: string;
  user: GameMemberUser | HiddenUser;
  role: GameRole;
}

export interface GameNode {
  id: string;
  description: string | null;
  startDate: string;
  startDay: string | null;
  scoreRecorded: boolean;
  shareToken: string | null;
  endDate: string | null;
  sportType: SportType;
  metadata: GameMetadataFragment;
  gameStatus: GameStatus;
  viewerGameRole: GameRole | null;
  visibility: GameVisibility;
  statEntryMode: StatEntryMode;
  viewerInvitation: ViewerGameInvitation | null;
  location: {
    name: string | null;
    address: {
      city: string;
      state: string | null;
      country: string;
    };
  } | null;
  participants: {
    edges: { node: GameParticipantFragment }[];
  };
}

export interface CreateBaseballGameInput {
  sportType: typeof SportType.BASEBALL;
  startDate: string;
  description?: string;
  location?: {
    address: {
      street?: string;
      city: string;
      state?: string;
      postalCode?: string;
      country: string;
    };
    coordinates?: {
      latitude: number;
      longitude: number;
    };
  };
  visibility?: GameVisibility;
  statEntryMode?: StatEntryMode;
  metadata: {
    innings?: number;
  };
}

export interface CreateBasketballGameInput {
  sportType: typeof SportType.BASKETBALL;
  startDate: string;
  description?: string;
  location?: {
    address: {
      street?: string;
      city: string;
      state?: string;
      postalCode?: string;
      country: string;
    };
    coordinates?: {
      latitude: number;
      longitude: number;
    };
  };
  visibility?: GameVisibility;
  statEntryMode?: StatEntryMode;
  metadata: {
    format: BasketballFormat;
    periods?: number;
  };
}

export interface CreateTennisGameInput {
  sportType: typeof SportType.TENNIS;
  startDate: string;
  description?: string;
  location?: {
    address: {
      street?: string;
      city: string;
      state?: string;
      postalCode?: string;
      country: string;
    };
    coordinates?: {
      latitude: number;
      longitude: number;
    };
  };
  visibility?: GameVisibility;
  statEntryMode?: StatEntryMode;
  metadata: {
    format: TennisFormat;
    bestOf?: number;
    tiebreakFinalSet?: boolean;
  };
}

export interface CreateFootballGameInput {
  sportType: typeof SportType.FOOTBALL;
  startDate: string;
  description?: string;
  location?: {
    address: {
      street?: string;
      city: string;
      state?: string;
      postalCode?: string;
      country: string;
    };
    coordinates?: {
      latitude: number;
      longitude: number;
    };
  };
  visibility?: GameVisibility;
  statEntryMode?: StatEntryMode;
  metadata: {
    format: FootballFormat;
    periods?: number;
  };
}

export interface CreatePickleballGameInput {
  sportType: typeof SportType.PICKLEBALL;
  startDate: string;
  description?: string;
  location?: {
    address: {
      street?: string;
      city: string;
      state?: string;
      postalCode?: string;
      country: string;
    };
    coordinates?: {
      latitude: number;
      longitude: number;
    };
  };
  visibility?: GameVisibility;
  statEntryMode?: StatEntryMode;
  metadata: {
    format: PickleballFormat;
    bestOf?: number;
    pointsPerGame?: number;
    winByTwo?: boolean;
    scoringType?: PickleballScoringType;
  };
}

export interface CreateVolleyballGameInput {
  sportType: typeof SportType.VOLLEYBALL;
  startDate: string;
  description?: string;
  location?: {
    address: {
      street?: string;
      city: string;
      state?: string;
      postalCode?: string;
      country: string;
    };
    coordinates?: {
      latitude: number;
      longitude: number;
    };
  };
  visibility?: GameVisibility;
  statEntryMode?: StatEntryMode;
  metadata: {
    format: VolleyballFormat;
    bestOf?: number;
    pointsPerSet?: number;
    pointsPerFinalSet?: number;
    winByTwo?: boolean;
  };
}

export type CreateGameInput =
  | CreateBaseballGameInput
  | CreateBasketballGameInput
  | CreateTennisGameInput
  | CreateFootballGameInput
  | CreatePickleballGameInput
  | CreateVolleyballGameInput;

export interface UpdateGameInput {
  id: string;
  description?: string | null;
  startDate?: string;
  location?: {
    address: {
      street?: string;
      city: string;
      state?: string;
      postalCode?: string;
      country: string;
    };
    coordinates?: {
      latitude: number;
      longitude: number;
    };
  } | null;
  metadata?: {
    baseball?: {
      innings?: number;
    };
    basketball?: {
      format?: BasketballFormat;
      periods?: number;
    };
    tennis?: {
      format?: TennisFormat;
      bestOf?: number;
      tiebreakFinalSet?: boolean;
    };
    football?: {
      format?: FootballFormat;
      periods?: number;
    };
    pickleball?: {
      format?: PickleballFormat;
      bestOf?: number;
      pointsPerGame?: number;
      winByTwo?: boolean;
      scoringType?: PickleballScoringType;
    };
    volleyball?: {
      format?: VolleyballFormat;
      bestOf?: number;
      pointsPerSet?: number;
      pointsPerFinalSet?: number;
      winByTwo?: boolean;
    };
  };
  visibility?: GameVisibility;
  statEntryMode?: StatEntryMode;
}

export interface AddTeamInput {
  gameId: string;
  name: string;
  description?: string;
  userIds?: string[];
}

export interface AddIndividualParticipantInput {
  gameId: string;
  userId: string;
}

// ---------- Participant Metadata Input (@oneOf -- exactly one key) ----------

export interface ParticipantMetadataInput {
  baseball?: { score: number };
  basketball?: { score: number };
  tennis?: {
    setsWon: number;
    sets: { gamesWon: number; tiebreakPoints?: number | null }[];
  };
  football?: { score: number };
  pickleball?: {
    gamesWon: number;
    games: { pointsScored: number }[];
  };
  volleyball?: {
    setsWon: number;
    sets: { pointsScored: number }[];
  };
}

export interface UpdateTeamParticipantInput {
  teamInstanceId: string;
  name?: string;
  description?: string;
  userIds?: string[];
  metadata?: ParticipantMetadataInput;
}

export interface UpdateParticipantScoreEntry {
  id: string;
  isTeam: boolean;
  metadata: ParticipantMetadataInput;
}

export interface RemoveTeamInstanceInput {
  teamInstanceId: string;
}

export interface RemoveIndividualParticipantInput {
  id: string;
}

export interface JoinTeamInput {
  teamInstanceId: string;
  userId: string;
}

export interface LeaveTeamInput {
  teamInstanceId: string;
  userId: string;
}

export interface ParticipantActionResult {
  success: boolean;
  participantId?: string;
  errorType?: string;
  message?: string;
}

export interface GameFilterParams {
  startAfter?: string;
  startBefore?: string;
  sportType?: SportType;
  userId?: string;
  gameStatus?: GameStatus;
  organizedByMe?: boolean;
  invitedToMe?: boolean;
  myGames?: boolean;
  nearLocation?: NearLocationInput;
}

export interface GameSortParams {
  field: GameSortField;
  direction: SortDirection;
}

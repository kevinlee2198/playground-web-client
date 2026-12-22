import {
  type GameOrigin,
  type GameRole,
  type GameSortField,
  type GameStatus,
  type GameVisibility,
  type PickleballScoringType,
  type SortDirection,
  type StatEntryMode,
  SportFormat,
  SportType,
} from "@/lib/constants";
import type { Edge, PageInfo } from "@/lib/graphql-connection";
import type { GameMediaNode } from "@/lib/types/game-media";
import type { ViewerGameInvitation } from "@/lib/types/game-invitation";
import type { Location } from "@/lib/types/location";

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

export interface UserRef {
  __typename: "User";
  id: string;
  displayName: string;
  username: string;
  profilePicture: {
    __typename: "ImageResource";
    thumbnailUrl: string | null;
  } | null;
}

export interface GuestParticipant {
  __typename: "GuestParticipant";
  id: string;
  displayName: string;
}

export interface HiddenUser {
  __typename: "HiddenUser";
}

export type GameUser = UserRef | HiddenUser;

export type IndividualParticipantWho = UserRef | GuestParticipant | HiddenUser;

export function isUserRef(
  member: GameUser | IndividualParticipantWho | null,
): member is UserRef {
  return member?.__typename === "User";
}

export interface BaseballGameMetadata {
  __typename: "BaseballGameMetadata";
  innings: number | null;
}

export interface BaseballParticipantMetadata {
  __typename: "BaseballParticipantMetadata";
  score: number;
}

export interface BasketballGameMetadata {
  __typename: "BasketballGameMetadata";
  basketballFormat: SportFormat.FIVE_ON_FIVE | SportFormat.THREE_ON_THREE;
  periods: number | null;
}

export interface TennisGameMetadata {
  __typename: "TennisGameMetadata";
  tennisFormat: SportFormat.SINGLES | SportFormat.DOUBLES;
  tennisBestOf: number;
  tiebreakFinalSet: boolean;
}

export interface FootballGameMetadata {
  __typename: "FootballGameMetadata";
  footballFormat: SportFormat.FLAG_FOOTBALL | SportFormat.AMERICAN_FOOTBALL;
  periods: number | null;
}

export interface PickleballGameMetadata {
  __typename: "PickleballGameMetadata";
  pickleballFormat: SportFormat.SINGLES | SportFormat.DOUBLES;
  pickleballBestOf: number | null;
  pointsPerGame: number | null;
  winByTwo: boolean | null;
  scoringType: PickleballScoringType | null;
}

export interface VolleyballGameMetadata {
  __typename: "VolleyballGameMetadata";
  volleyballFormat: SportFormat.INDOOR | SportFormat.BEACH;
  volleyballBestOf: number | null;
  pointsPerSet: number | null;
  pointsPerFinalSet: number | null;
  winByTwo: boolean | null;
}

export type GameMetadata =
  | BaseballGameMetadata
  | BasketballGameMetadata
  | TennisGameMetadata
  | FootballGameMetadata
  | PickleballGameMetadata
  | VolleyballGameMetadata;

export interface BasketballParticipantMetadata {
  __typename: "BasketballParticipantMetadata";
  score: number;
}

export interface TennisSetScore {
  gamesWon: number;
  tiebreakPoints: number | null;
}

export interface TennisParticipantMetadata {
  __typename: "TennisParticipantMetadata";
  setsWon: number;
  sets: TennisSetScore[];
}

export interface FootballParticipantMetadata {
  __typename: "FootballParticipantMetadata";
  score: number;
}

export interface PickleballGameScore {
  pointsScored: number;
}

export interface PickleballParticipantMetadata {
  __typename: "PickleballParticipantMetadata";
  gamesWon: number;
  games: PickleballGameScore[];
}

export interface VolleyballSetScore {
  pointsScored: number;
}

export interface VolleyballParticipantMetadata {
  __typename: "VolleyballParticipantMetadata";
  setsWon: number;
  sets: VolleyballSetScore[];
}

export type ParticipantMetadata =
  | BaseballParticipantMetadata
  | BasketballParticipantMetadata
  | TennisParticipantMetadata
  | FootballParticipantMetadata
  | PickleballParticipantMetadata
  | VolleyballParticipantMetadata;

export interface TeamInstanceNode {
  __typename: "TeamInstance";
  id: string;
  name: string | null;
  roster: GameUser[];
  guests: GuestParticipant[];
  metadata: ParticipantMetadata | null;
}

export interface TeamInstanceDetail {
  __typename: "TeamInstance";
  id: string;
  name: string | null;
  description: string | null;
  roster: GameUser[];
  guests: GuestParticipant[];
  metadata: ParticipantMetadata | null;
}

export interface IndividualParticipantNode {
  __typename: "IndividualParticipant";
  id: string;
  participant: IndividualParticipantWho | null;
  metadata: ParticipantMetadata | null;
}

export type GameParticipant = TeamInstanceNode | IndividualParticipantNode;

export type GameParticipantDetail =
  | TeamInstanceDetail
  | IndividualParticipantNode;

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
  metadata: GameMetadata;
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
    edges: Edge<GameParticipant>[];
  };
}

export interface GameViewerCan {
  update: boolean;
  delete: boolean;
  start: boolean;
  end: boolean;
  cancel: boolean;
  finalizeResults: boolean;
  unfinalizeResults: boolean;
  manageEditors: boolean;
  invite: boolean;
  enterStats: boolean;
  enterOwnStats: boolean;
  join: boolean;
  leave: boolean;
  addParticipants: boolean;
  addMedia: boolean;
  moderateMedia: boolean;
  reportResult: boolean;
  confirmResult: boolean;
  disputeResult: boolean;
  voidResult: boolean;
  reschedule: boolean;
  forfeit: boolean;
}

export interface GameRecording {
  recordedAt: string;
  recordedBy: UserRef | null;
}

export interface GameDetail {
  id: string;
  description: string | null;
  startDate: string;
  startDay: string | null;
  scoreRecorded: boolean;
  shareToken: string | null;
  origin: GameOrigin;
  recording: GameRecording | null;
  endDate: string | null;
  sportType: SportType;
  metadata: GameMetadata;
  gameStatus: GameStatus;
  viewerGameRole: GameRole | null;
  viewerCan: GameViewerCan;
  visibility: GameVisibility;
  statEntryMode: StatEntryMode;
  viewerInvitation: ViewerGameInvitation | null;
  location: Location | null;
  participants: {
    edges: Edge<GameParticipantDetail>[];
    pageInfo: PageInfo;
  };
  media: {
    edges: Edge<GameMediaNode>[];
    pageInfo: PageInfo;
  };
}

export interface CreateBaseballGameInput {
  sportType: SportType.BASEBALL;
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
  sportType: SportType.BASKETBALL;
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
    format: SportFormat.FIVE_ON_FIVE | SportFormat.THREE_ON_THREE;
    periods?: number;
  };
}

export interface CreateTennisGameInput {
  sportType: SportType.TENNIS;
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
    format: SportFormat.SINGLES | SportFormat.DOUBLES;
    bestOf?: number;
    tiebreakFinalSet?: boolean;
  };
}

export interface CreateFootballGameInput {
  sportType: SportType.FOOTBALL;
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
    format: SportFormat.FLAG_FOOTBALL | SportFormat.AMERICAN_FOOTBALL;
    periods?: number;
  };
}

export interface CreatePickleballGameInput {
  sportType: SportType.PICKLEBALL;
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
    format: SportFormat.SINGLES | SportFormat.DOUBLES;
    bestOf?: number;
    pointsPerGame?: number;
    winByTwo?: boolean;
    scoringType?: PickleballScoringType;
  };
}

export interface CreateVolleyballGameInput {
  sportType: SportType.VOLLEYBALL;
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
    format: SportFormat.INDOOR | SportFormat.BEACH;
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
      format?: SportFormat.FIVE_ON_FIVE | SportFormat.THREE_ON_THREE;
      periods?: number;
    };
    tennis?: {
      format?: SportFormat.SINGLES | SportFormat.DOUBLES;
      bestOf?: number;
      tiebreakFinalSet?: boolean;
    };
    football?: {
      format?: SportFormat.FLAG_FOOTBALL | SportFormat.AMERICAN_FOOTBALL;
      periods?: number;
    };
    pickleball?: {
      format?: SportFormat.SINGLES | SportFormat.DOUBLES;
      bestOf?: number;
      pointsPerGame?: number;
      winByTwo?: boolean;
      scoringType?: PickleballScoringType;
    };
    volleyball?: {
      format?: SportFormat.INDOOR | SportFormat.BEACH;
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

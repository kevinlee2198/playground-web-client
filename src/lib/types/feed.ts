import type { Edge, PageInfo } from "@/lib/graphql-connection";
import type {
  GameRole,
  GameStatus,
  GameVisibility,
  SportType,
  StatEntryMode,
} from "@/graphql/enums.generated";
import type { GameMetadata, GameParticipant } from "@/lib/types/game";
import type { ViewerGameInvitation } from "@/lib/types/game-invitation";

export interface FeedUser {
  id: string;
  displayName: string;
  profilePicture: FeedProfilePicture | null;
}

export interface FeedProfilePicture {
  __typename: "ImageResource";
  thumbnailUrl: string | null;
}

/**
 * `nodes` is capped by the server at 10.
 */
export interface ViewerFollowingUsers {
  nodes: FeedUser[];
}

export interface FeedLocation {
  name: string | null;
  address: {
    city: string;
    state: string | null;
    country: string;
  };
}

export interface FeedGameNode {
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
  location: FeedLocation | null;
  participants: {
    edges: Edge<GameParticipant>[];
  };
  viewerFollowingUsers: ViewerFollowingUsers;
}

export interface FeedGamesResult {
  edges: Edge<FeedGameNode>[];
  pageInfo: PageInfo;
}

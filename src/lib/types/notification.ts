import { SportType } from "@/graphql/enums.generated";

interface BaseNotification {
  id: string;
  isRead: boolean;
  createdDate: string;
}

export interface NotificationUser {
  id: string;
  username: string;
  displayName: string;
}

export interface NotificationGame {
  id: string;
  sportType: SportType;
}

export interface AddedToGameGame extends NotificationGame {
  startDate: string;
  startDay: string | null;
}

export interface NewFollowerNotification extends BaseNotification {
  __typename: "NewFollowerNotification";
  follower: NotificationUser;
}

export interface GameStartedNotification extends BaseNotification {
  __typename: "GameStartedNotification";
  game: NotificationGame | null;
}

export interface AddedToGameNotification extends BaseNotification {
  __typename: "AddedToGameNotification";
  game: AddedToGameGame | null;
  addedBy: NotificationUser | null;
}

export interface GameInvitationReceivedNotification extends BaseNotification {
  __typename: "GameInvitationReceivedNotification";
  inviter: NotificationUser;
  game: NotificationGame | null;
  invitation: { id: string } | null;
}

export interface FollowRequestReceivedNotification extends BaseNotification {
  __typename: "FollowRequestReceivedNotification";
  requester: NotificationUser;
  followRequest: { id: string } | null;
}

export interface FollowRequestApprovedNotification extends BaseNotification {
  __typename: "FollowRequestApprovedNotification";
  approver: NotificationUser;
}

export type KnownNotification =
  | NewFollowerNotification
  | GameStartedNotification
  | AddedToGameNotification
  | GameInvitationReceivedNotification
  | FollowRequestReceivedNotification
  | FollowRequestApprovedNotification;

export type Notification =
  | KnownNotification
  | (BaseNotification & { __typename: string });

export function isKnownNotificationType(
  n: Notification,
): n is KnownNotification {
  return (
    n.__typename === "NewFollowerNotification" ||
    n.__typename === "GameStartedNotification" ||
    n.__typename === "AddedToGameNotification" ||
    n.__typename === "GameInvitationReceivedNotification" ||
    n.__typename === "FollowRequestReceivedNotification" ||
    n.__typename === "FollowRequestApprovedNotification"
  );
}

export interface NotificationEdge {
  cursor: string;
  node: Notification;
}

export interface NotificationPageInfo {
  hasNextPage: boolean;
  endCursor: string | null;
}

export interface NotificationConnection {
  edges: NotificationEdge[];
  pageInfo: NotificationPageInfo;
}

export interface NotificationEvent {
  notification: Notification | null;
}

export interface FetchNotificationsResult {
  success: boolean;
  edges: NotificationEdge[] | null;
  pageInfo: NotificationPageInfo | null;
  error: string | null;
}

export interface MarkNotificationsAsReadResult {
  success: boolean;
  notifications: Notification[] | null;
  errorType?: string;
  message?: string;
}

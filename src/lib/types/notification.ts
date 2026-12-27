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

type KnownNotification =
  | NewFollowerNotification
  | GameStartedNotification
  | AddedToGameNotification
  | GameInvitationReceivedNotification
  | FollowRequestReceivedNotification
  | FollowRequestApprovedNotification;

export type Notification =
  | KnownNotification
  | (BaseNotification & { __typename: string });

export interface MarkNotificationsAsReadResult {
  success: boolean;
  notifications: Notification[] | null;
  errorType?: string;
  message?: string;
}

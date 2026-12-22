import type { ChatRoomRole } from "@/graphql/enums.generated";
import type { Resource } from "@/lib/types/resource";

export interface ChatUser {
  id: string;
  firstName: string | null;
  lastName: string | null;
  displayName: string;
}

interface ChatMessageBase {
  id: string;
  createdDate: string;
}

interface UserChatMessageBase extends ChatMessageBase {
  user: ChatUser;
  updatedDate: string | null;
  deletedDate: string | null;
  replyTo: ChatMessageReplyTo | null;
}

export interface TextChatMessageNode extends UserChatMessageBase {
  __typename: "TextChatMessage";
  content: string | null; // null when deleted
}

export interface MediaChatMessageNode extends UserChatMessageBase {
  __typename: "MediaChatMessage";
  resource: Resource | null;
  caption: string | null;
}

export type UserChatMessageNode = TextChatMessageNode | MediaChatMessageNode;

export interface MemberJoinedChatMessageNode extends ChatMessageBase {
  __typename: "MemberJoinedChatMessage";
  member: ChatUser;
}

export interface MemberLeftChatMessageNode extends ChatMessageBase {
  __typename: "MemberLeftChatMessage";
  member: ChatUser;
}

export type SystemChatMessageNode =
  | MemberJoinedChatMessageNode
  | MemberLeftChatMessageNode;

export type ChatMessageNode = UserChatMessageNode | SystemChatMessageNode;

interface ChatMessageReplyToBase {
  id: string;
  user: ChatUser;
  deletedDate: string | null;
}

export interface TextChatMessageReplyTo extends ChatMessageReplyToBase {
  __typename: "TextChatMessage";
  content: string | null;
}

export interface MediaChatMessageReplyTo extends ChatMessageReplyToBase {
  __typename: "MediaChatMessage";
  caption: string | null;
  resource: Resource | null;
}

export type ChatMessageReplyTo =
  | TextChatMessageReplyTo
  | MediaChatMessageReplyTo;

export interface ChatRoomMemberNode {
  id: string;
  user: ChatUser;
  role: ChatRoomRole;
  joinedDate: string;
}

interface ChatRoomListBase {
  id: string;
  createdDate: string;
  lastModifiedDate: string | null;
  members: {
    edges: { node: { user: ChatUser } }[];
  };
  chatMessages?: {
    edges: { node: ChatMessageNode }[];
  };
}

export interface DirectMessageChatRoomListNode extends ChatRoomListBase {
  __typename: "DirectMessageChatRoom";
}

export interface GroupChatRoomListNode extends ChatRoomListBase {
  __typename: "GroupChatRoom";
  name: string;
}

export type ChatRoomListNode =
  | DirectMessageChatRoomListNode
  | GroupChatRoomListNode;

export interface ChatRoomViewerCan {
  sendMessage: boolean;
  addMember: boolean;
  removeMember: boolean;
  rename: boolean;
  leave: boolean;
  updateMemberRole: boolean;
}

interface ChatRoomDetailBase {
  id: string;
  createdDate: string;
  lastModifiedDate: string | null;
  viewerCan: ChatRoomViewerCan;
  members: {
    edges: { cursor: string; node: ChatRoomMemberNode }[];
    pageInfo: import("@/lib/graphql-connection").PageInfo;
  };
}

export interface DirectMessageChatRoomDetailNode extends ChatRoomDetailBase {
  __typename: "DirectMessageChatRoom";
}

export interface GroupChatRoomDetailNode extends ChatRoomDetailBase {
  __typename: "GroupChatRoom";
  name: string;
}

export type ChatRoomDetailNode =
  | DirectMessageChatRoomDetailNode
  | GroupChatRoomDetailNode;

export interface MutualFollowUser {
  id: string;
  displayName: string;
  username: string;
  profilePicture: {
    __typename: "ImageResource";
    thumbnailUrl: string | null;
  } | null;
}

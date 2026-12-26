import type {
  ChatMessagePreviewFragment,
  ChatRoomEntryFragment,
} from "@/components/chat/chat-room-list-item.generated";
import type { ChatRoomMemberFragment } from "@/components/chat/member-list-panel.generated";
import type { PageInfo } from "@/lib/graphql-connection";

export type ChatRoomListNode = ChatRoomEntryFragment & {
  chatMessages?: { edges: { node: ChatMessagePreviewFragment }[] };
};

export interface ChatRoomViewerCan {
  sendMessage: boolean;
  addMember: boolean;
  removeMember: boolean;
  leave: boolean;
  updateMemberRole: boolean;
}

interface ChatRoomDetailBase {
  id: string;
  viewerCan: ChatRoomViewerCan;
  members: {
    edges: { node: ChatRoomMemberFragment }[];
    pageInfo: PageInfo;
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

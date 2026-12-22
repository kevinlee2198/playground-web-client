import type {
  ChatMessageNode,
  ChatRoomListNode,
  ChatRoomMemberNode,
} from "@/lib/types/chat";

interface ChatEventBase {
  createdDate: string;
  chatRoomId: string;
  chatRoom: ChatRoomListNode | null;
}

export interface ChatMessageSentEvent extends ChatEventBase {
  __typename: "ChatMessageSentEvent";
  chatMessage: ChatMessageNode;
}

export interface ChatMessageUpdatedEvent extends ChatEventBase {
  __typename: "ChatMessageUpdatedEvent";
  chatMessage: ChatMessageNode;
}

export interface ChatMessageDeletedEvent extends ChatEventBase {
  __typename: "ChatMessageDeletedEvent";
  chatMessage: ChatMessageNode;
}

export interface ChatRoomMemberAddedEvent extends ChatEventBase {
  __typename: "ChatRoomMemberAddedEvent";
  member: ChatRoomMemberNode;
}

export interface ChatRoomMemberRemovedEvent extends ChatEventBase {
  __typename: "ChatRoomMemberRemovedEvent";
  userId: number;
}

export type ChatEvent =
  | ChatMessageSentEvent
  | ChatMessageUpdatedEvent
  | ChatMessageDeletedEvent
  | ChatRoomMemberAddedEvent
  | ChatRoomMemberRemovedEvent;

import type { ChatRoomEntryFragment } from "@/components/chat/chat-room-list-item.generated";
import type { ChatRoomMemberFragment } from "@/components/chat/member-list-panel.generated";
import type { ChatMessageFragment } from "@/components/chat/message-list.generated";

interface ChatEventBase {
  createdDate: string;
  chatRoomId: string;
  chatRoom: ChatRoomEntryFragment | null;
}

export interface ChatMessageSentEvent extends ChatEventBase {
  __typename: "ChatMessageSentEvent";
  chatMessage: ChatMessageFragment;
}

export interface ChatMessageUpdatedEvent extends ChatEventBase {
  __typename: "ChatMessageUpdatedEvent";
  chatMessage: ChatMessageFragment;
}

export interface ChatMessageDeletedEvent extends ChatEventBase {
  __typename: "ChatMessageDeletedEvent";
  chatMessage: ChatMessageFragment;
}

export interface ChatRoomMemberAddedEvent extends ChatEventBase {
  __typename: "ChatRoomMemberAddedEvent";
  member: ChatRoomMemberFragment;
}

export interface ChatRoomMemberRemovedEvent extends ChatEventBase {
  __typename: "ChatRoomMemberRemovedEvent";
  userId: string;
}

export type ChatEvent =
  | ChatMessageSentEvent
  | ChatMessageUpdatedEvent
  | ChatMessageDeletedEvent
  | ChatRoomMemberAddedEvent
  | ChatRoomMemberRemovedEvent;

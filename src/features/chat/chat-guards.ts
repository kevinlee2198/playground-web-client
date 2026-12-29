import type { ChatMessageFragment } from "@/components/chat/message-list.generated";

type UserTypename = "TextChatMessage" | "MediaChatMessage";
type SystemTypename = "MemberJoinedChatMessage" | "MemberLeftChatMessage";

interface AnyChatMessage {
  __typename: ChatMessageFragment["__typename"];
}

export type UserChatMessage = Extract<ChatMessageFragment, { __typename: UserTypename }>;
export type SystemChatMessage = Extract<ChatMessageFragment, { __typename: SystemTypename }>;

export function isUserChatMessage<TMessage extends AnyChatMessage>(
  msg: TMessage,
): msg is Extract<TMessage, { __typename: UserTypename }> {
  return (
    msg.__typename === "TextChatMessage" ||
    msg.__typename === "MediaChatMessage"
  );
}

export function isSystemChatMessage<TMessage extends AnyChatMessage>(
  msg: TMessage,
): msg is Extract<TMessage, { __typename: SystemTypename }> {
  return (
    msg.__typename === "MemberJoinedChatMessage" ||
    msg.__typename === "MemberLeftChatMessage"
  );
}

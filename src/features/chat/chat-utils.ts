import type { Translator } from "@/i18n/translator";
import { CHAT_MESSAGE_MAX_LENGTH } from "@/lib/constants";
import {
  isSystemChatMessage,
  isUserChatMessage,
} from "@/features/chat/chat-guards";
import type { OpenChatRoom } from "./chat-members";
import type { ChatRoomEntryFragment } from "./chat-room-list-item.generated";
import type { ChatMessageFragment } from "./message-list.generated";

export interface TimeLabels {
  yesterday: string;
  yesterdayWithTime: (time: string) => string;
  justNow: string;
  minutesAgo: (count: number) => string;
  hoursAgo: (count: number) => string;
}

export function formatMessageTime(
  dateString: string,
  locale: string,
  labels: Pick<TimeLabels, "yesterdayWithTime">,
): string {
  const date = new Date(dateString);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  const messageDate = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
  );

  const timeFormatter = new Intl.DateTimeFormat(locale, {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });

  if (messageDate.getTime() === today.getTime()) {
    return timeFormatter.format(date);
  } else if (messageDate.getTime() === yesterday.getTime()) {
    return labels.yesterdayWithTime(timeFormatter.format(date));
  } else if (date.getFullYear() === now.getFullYear()) {
    const dateTimeFormatter = new Intl.DateTimeFormat(locale, {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    });
    return dateTimeFormatter.format(date);
  } else {
    const dateTimeFormatter = new Intl.DateTimeFormat(locale, {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    });
    return dateTimeFormatter.format(date);
  }
}

export function formatRelativeTime(
  dateString: string,
  locale: string,
  labels: TimeLabels,
): string {
  const date = new Date(dateString);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMinutes = Math.floor(diffMs / (1000 * 60));
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60));

  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  const messageDate = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
  );

  if (diffMinutes < 1) {
    return labels.justNow;
  } else if (diffMinutes < 60) {
    return labels.minutesAgo(diffMinutes);
  } else if (diffHours < 24 && messageDate.getTime() === today.getTime()) {
    return labels.hoursAgo(diffHours);
  } else if (messageDate.getTime() === yesterday.getTime()) {
    return labels.yesterday;
  } else if (date.getFullYear() === now.getFullYear()) {
    const dateFormatter = new Intl.DateTimeFormat(locale, {
      month: "short",
      day: "numeric",
    });
    return dateFormatter.format(date);
  } else {
    const dateFormatter = new Intl.DateTimeFormat(locale, {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
    return dateFormatter.format(date);
  }
}

export function messageToSend(typed: string) {
  const trimmed = typed.trim();
  return { trimmed, isOverLimit: trimmed.length > CHAT_MESSAGE_MAX_LENGTH };
}

export function getChatRoomDisplayName(
  room: ChatRoomEntryFragment | OpenChatRoom,
  currentUserId: string,
  t: Translator<"chat">,
): string {
  if (room.__typename === "GroupChatRoom") return room.name;
  const otherMember = room.members.edges.find(
    (e) => e.node.user.id !== currentUserId,
  );
  if (!otherMember) return t("unnamedRoom");
  return otherMember.node.user.displayName;
}

export function shouldShowSender(
  messages: ChatMessageFragment[],
  index: number,
): boolean {
  if (index === 0) return true;
  const current = messages[index];
  const previous = messages[index - 1];

  if (isSystemChatMessage(current) || isSystemChatMessage(previous))
    return true;

  if (isUserChatMessage(current) && isUserChatMessage(previous)) {
    if (current.user.id !== previous.user.id) return true;

    const timeDiff =
      new Date(current.createdDate).getTime() -
      new Date(previous.createdDate).getTime();
    if (timeDiff > 5 * 60 * 1000) return true;
  }

  return false;
}

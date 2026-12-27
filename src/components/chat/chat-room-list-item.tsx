"use client";

import type { ChatRoomNode } from "@/app/api/read/chat-rooms/read-chat-rooms";
import {
  formatRelativeTime,
  getChatRoomDisplayName,
} from "@/components/chat/chat-utils";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { TypographyMuted, TypographySmall } from "@/components/ui/typography";
import { useViewerTimeZone } from "@/hooks/use-viewer-time-zone";
import { isSystemChatMessage, isUserChatMessage } from "@/lib/types/chat-guards";
import { cn } from "@/lib/utils";
import { useLocale, useTranslations } from "next-intl";

interface ChatRoomListItemProps {
  room: ChatRoomNode;
  isSelected: boolean;
  currentUserId: string;
  onClick: () => void;
  hasUnread: boolean;
}

export function ChatRoomListItem({
  room,
  isSelected,
  currentUserId,
  onClick,
  hasUnread,
}: ChatRoomListItemProps) {
  const t = useTranslations("chat");
  const tTime = useTranslations("chat.time");
  const locale = useLocale();
  const isInBrowser = useViewerTimeZone() !== null;
  const timeLabels = {
    yesterday: tTime("yesterday"),
    yesterdayWithTime: (time: string) => tTime("yesterdayWithTime", { time }),
    justNow: tTime("justNow"),
    minutesAgo: (count: number) => tTime("minutesAgo", { count }),
    hoursAgo: (count: number) => tTime("hoursAgo", { count }),
  };

  const displayName = getChatRoomDisplayName(room, currentUserId);

  const avatarFallback = displayName.charAt(0).toUpperCase();

  const { lastMessage } = room;

  let lastMessagePreview = "";
  let lastMessageTime = "";

  if (lastMessage) {
    lastMessageTime = formatRelativeTime(
      lastMessage.createdDate,
      locale,
      timeLabels,
    );

    if (isUserChatMessage(lastMessage)) {
      if (lastMessage.deletedDate) {
        lastMessagePreview = t("message.deleted");
      } else if (lastMessage.__typename === "TextChatMessage") {
        const content = lastMessage.content;
        if (content) {
          lastMessagePreview =
            content.length > 50 ? `${content.substring(0, 50)}…` : content;
        }
      } else if (!lastMessage.resource) {
        lastMessagePreview = t("message.fileMissing");
      } else if (lastMessage.resource.__typename === "ImageResource") {
        lastMessagePreview = t("message.imageAttachment");
      } else {
        lastMessagePreview = t("message.fileAttachment");
      }

      if (
        lastMessagePreview &&
        room.__typename === "GroupChatRoom" &&
        lastMessage.user.id !== currentUserId
      ) {
        lastMessagePreview = t("lastMessageBy", {
          name: lastMessage.user.displayName,
          message: lastMessagePreview,
        });
      }
    } else if (isSystemChatMessage(lastMessage)) {
      lastMessagePreview = t(`systemMessage.${lastMessage.__typename}`, {
        name: lastMessage.member.displayName,
      });
    }
  }

  return (
    <button
      onClick={onClick}
      className={cn(
        "w-full flex items-start gap-3 p-3 text-left transition-colors hover:bg-accent/50",
        isSelected && "bg-accent",
      )}
    >
      <Avatar size="default" className="shrink-0 mt-0.5">
        <AvatarFallback>{avatarFallback}</AvatarFallback>
      </Avatar>

      <div className="flex-1 min-w-0">
        <div className="flex items-baseline justify-between gap-2 mb-1">
          <TypographySmall as="h3" className="truncate font-semibold">
            {displayName}
          </TypographySmall>
          <div className="flex items-center gap-1.5 shrink-0">
            {lastMessageTime && (
              <span className="text-xs text-muted-foreground">
                {isInBrowser ? lastMessageTime : "\u00a0"}
              </span>
            )}
            {hasUnread && (
              <span className="relative h-2.5 w-2.5 rounded-full bg-primary">
                <span className="sr-only">{t("newMessages")}</span>
              </span>
            )}
          </div>
        </div>

        {lastMessagePreview && (
          <TypographyMuted
            className={cn(
              "truncate",
              lastMessage &&
                isUserChatMessage(lastMessage) &&
                lastMessage.deletedDate &&
                "italic",
            )}
          >
            {lastMessagePreview}
          </TypographyMuted>
        )}
      </div>
    </button>
  );
}

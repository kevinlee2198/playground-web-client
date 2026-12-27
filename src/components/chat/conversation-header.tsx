"use client";

import type { ChatRoom } from "@/app/api/read/chat-room/read-chat-room";
import { Button } from "@/components/ui/button";
import { TypographyH5 } from "@/components/ui/typography";
import { cn } from "@/lib/utils";
import { ArrowLeft, Users } from "lucide-react";
import { useTranslations } from "next-intl";
import { getChatRoomDisplayName } from "./chat-utils";

interface ConversationHeaderProps {
  room: ChatRoom | null;
  currentUserId: string;
  onToggleMembers: () => void;
  onBack: () => void;
}

export function ConversationHeader({
  room,
  currentUserId,
  onToggleMembers,
  onBack,
}: ConversationHeaderProps) {
  const t = useTranslations("chat");
  const tMembers = useTranslations("chat.members");

  return (
    <div
      className={cn(
        "flex items-center gap-3 border-b bg-background px-4 py-3",
        !room && "md:hidden",
      )}
    >
      <Button
        variant="ghost"
        size="icon"
        className="size-11 shrink-0 md:hidden"
        onClick={onBack}
        aria-label={t("back")}
      >
        <ArrowLeft className="h-5 w-5" />
      </Button>

      {room ? (
        <>
          <div className="flex-1 truncate">
            <TypographyH5 as="h2" className="truncate">
              {getChatRoomDisplayName(room, currentUserId)}
            </TypographyH5>
          </div>

          <Button
            variant="ghost"
            size="icon"
            className="size-11 shrink-0 md:size-9"
            onClick={onToggleMembers}
            aria-label={tMembers("title")}
          >
            <Users className="h-5 w-5" />
          </Button>
        </>
      ) : null}
    </div>
  );
}

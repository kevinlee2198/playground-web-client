"use client";

import { ChatRoomListItem } from "@/components/chat/chat-room-list-item";
import { Button } from "@/components/ui/button";
import { buttonVariants } from "@/components/ui/button-variants";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { ScrollArea } from "@/components/ui/scroll-area";
import { TypographyMuted } from "@/components/ui/typography";
import { Link } from "@/i18n/navigation";
import type { Edge } from "@/lib/graphql-connection";
import type { ChatRoomListNode } from "@/lib/types/chat";
import { MessageCircle, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";

interface ChatRoomListProps {
  rooms: Edge<ChatRoomListNode>[];
  isLoadingMore: boolean;
  onLoadMore: () => void;
  selectedRoomId: string | null;
  currentUserId: string;
  onSelectRoom: (roomId: string) => void;
  onNewChatClick: () => void;
  unreadRoomIds: Set<string>;
}

export function ChatRoomList({
  rooms,
  isLoadingMore,
  onLoadMore,
  selectedRoomId,
  currentUserId,
  onSelectRoom,
  onNewChatClick,
  unreadRoomIds,
}: ChatRoomListProps) {
  const t = useTranslations("chat");
  const tCommon = useTranslations("common");
  const sentinelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          onLoadMore();
        }
      },
      { rootMargin: "100px" },
    );

    observer.observe(sentinel);

    return () => {
      observer.disconnect();
    };
  }, [onLoadMore]);

  if (rooms.length === 0) {
    return (
      <div className="flex flex-col h-full">
        <div className="p-3 border-b">
          <Button className="w-full" variant="outline" onClick={onNewChatClick}>
            <Plus className="mr-2 h-4 w-4" />
            {t("newChat")}
          </Button>
        </div>
        <Empty className="flex-1 border-none">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <MessageCircle />
            </EmptyMedia>
            <EmptyTitle className="font-display font-semibold">
              {t("noRooms")}
            </EmptyTitle>
            <EmptyDescription>{t("createFirst")}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Link href="/search" className={buttonVariants({ variant: "outline" })}>
              {t("findPeople")}
            </Link>
          </EmptyContent>
        </Empty>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      <div className="p-3 border-b">
        <Button className="w-full" variant="outline" onClick={onNewChatClick}>
          <Plus className="mr-2 h-4 w-4" />
          {t("newChat")}
        </Button>
      </div>

      <ScrollArea className="flex-1">
        <div className="flex flex-col">
          {rooms.map((edge) => (
            <ChatRoomListItem
              key={edge.node.id}
              room={edge.node}
              isSelected={selectedRoomId === edge.node.id}
              currentUserId={currentUserId}
              onClick={() => onSelectRoom(edge.node.id)}
              hasUnread={unreadRoomIds.has(edge.node.id)}
            />
          ))}

          <div ref={sentinelRef} className="h-px" />

          {isLoadingMore && (
            <div className="p-4 text-center">
              <TypographyMuted>{tCommon("pending.loading")}</TypographyMuted>
            </div>
          )}
        </div>
      </ScrollArea>
    </div>
  );
}

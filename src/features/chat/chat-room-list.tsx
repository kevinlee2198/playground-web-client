"use client";

import type { ChatRoomEdge } from "@/app/api/read/chat-rooms/read-chat-rooms";
import { ChatRoomListItem } from "@/components/chat/chat-room-list-item";
import { EndOfList } from "@/components/playground/end-of-list";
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
import { useIsPageVisible } from "@/hooks/use-is-page-visible";
import type { MorePages } from "@/hooks/use-next-pages";
import { useViewerTimeZone } from "@/hooks/use-viewer-time-zone";
import { Link } from "@/i18n/navigation";
import { MessageCircle, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId } from "react";

export function chatRowId(roomId: string) {
  return `chat-${roomId}`;
}

interface ChatRoomListProps {
  rooms: ChatRoomEdge[];
  more: MorePages;
  selectedRoomId: string | null;
  currentUserId: string;
  onSelectRoom: (roomId: string) => void;
  onNewChatClick: () => void;
}

export function ChatRoomList({
  rooms,
  more,
  selectedRoomId,
  currentUserId,
  onSelectRoom,
  onNewChatClick,
}: ChatRoomListProps) {
  const t = useTranslations("chat");
  const listId = useId();
  const isInBrowser = useViewerTimeZone() !== null;
  const isPageVisible = useIsPageVisible();
  const roomOnScreen = isPageVisible || !isInBrowser ? selectedRoomId : null;

  const lastRoom = rooms.at(-1);

  if (!lastRoom && !more.hasNextPage) {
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

      <ScrollArea className="min-h-0 flex-1">
        <div id={listId} className="flex flex-col [overflow-anchor:none]">
          {rooms.map((edge) => (
            <div key={edge.node.id} id={chatRowId(edge.node.id)}>
              <ChatRoomListItem
                room={edge.node}
                isSelected={selectedRoomId === edge.node.id}
                currentUserId={currentUserId}
                onClick={() => onSelectRoom(edge.node.id)}
                hasUnread={!edge.node.isRead && edge.node.id !== roomOnScreen}
              />
            </div>
          ))}

          {more.hasNextPage ? (
            <EndOfList
              {...more}
              headingId={lastRoom ? chatRowId(lastRoom.node.id) : listId}
            />
          ) : null}
        </div>
      </ScrollArea>
    </div>
  );
}

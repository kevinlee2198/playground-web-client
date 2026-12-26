"use client";

import type {
  ChatRoomEdge,
  ChatRoomNode,
  ChatRoomsPage,
} from "@/app/api/read/chat-rooms/read-chat-rooms";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
} from "@/components/ui/empty";
import { useChatRooms } from "@/hooks/use-chat-rooms";
import { useChatSubscription } from "@/hooks/use-chat-subscription";
import { usePathname, useRouter } from "@/i18n/navigation";
import type { ChatEvent } from "@/lib/types/chat-event";
import { MessageSquarePlus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import { ChatRoomList } from "./chat-room-list";
import type {
  ChatMessagePreviewFragment,
  ChatRoomEntryFragment,
} from "./chat-room-list-item.generated";
import { ConversationView } from "./conversation-view";
import { CreateChatRoomDialog } from "./create-chat-room-dialog";

interface ChatLayoutProps {
  firstPage: ChatRoomsPage;
  currentUserId: string;
  initialRoomId: string | null;
}

type MobileView = "list" | "conversation";

function withLastMessage(
  rooms: ChatRoomEdge[],
  roomId: string,
  message: ChatMessagePreviewFragment,
): ChatRoomEdge[] {
  return rooms.map((edge) =>
    edge.node.id === roomId
      ? {
          ...edge,
          node: { ...edge.node, chatMessages: { edges: [{ node: message }] } },
        }
      : edge,
  );
}

function upsertRoom(
  rooms: ChatRoomEdge[],
  room: ChatRoomEntryFragment,
  message?: ChatMessagePreviewFragment,
): ChatRoomEdge[] {
  const shown = rooms.find((edge) => edge.node.id === room.id);
  const chatMessages = message
    ? { edges: [{ node: message }] }
    : (shown?.node.chatMessages ?? { edges: [] });
  const entry = { node: { ...room, chatMessages } };
  return shown
    ? rooms.map((edge) => (edge === shown ? entry : edge))
    : [...rooms, entry];
}

export function ChatLayout({
  firstPage,
  currentUserId,
  initialRoomId,
}: ChatLayoutProps) {
  const t = useTranslations("chat");
  const router = useRouter();
  const pathname = usePathname();

  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(
    initialRoomId,
  );
  const [mobileView, setMobileView] = useState<MobileView>(
    initialRoomId ? "conversation" : "list",
  );
  const [createDialogOpen, setCreateDialogOpen] = useState(false);

  const { rooms, more, changeRooms, readAgain } = useChatRooms(firstPage);

  const [unreadRoomIds, setUnreadRoomIds] = useState<Set<string>>(new Set());
  const conversationListenersRef = useRef(
    new Set<(event: ChatEvent) => void>(),
  );
  const [reconnectCounter, setReconnectCounter] = useState(0);

  const selectedRoomIdRef = useRef(selectedRoomId);
  useEffect(() => {
    selectedRoomIdRef.current = selectedRoomId;
  }, [selectedRoomId]);

  useEffect(() => {
    if (selectedRoomId) {
      router.replace(`${pathname}?room=${selectedRoomId}`, { scroll: false });
    } else {
      router.replace(pathname, { scroll: false });
    }
  }, [selectedRoomId, router, pathname]);

  const dispatchToConversation = useCallback((event: ChatEvent) => {
    conversationListenersRef.current.forEach((listener) => listener(event));
  }, []);

  const subscribeToConversationEvents = useCallback(
    (listener: (event: ChatEvent) => void) => {
      const listeners = conversationListenersRef.current;
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    [],
  );

  const handleChatEvent = useCallback(
    (event: ChatEvent) => {
      const { chatRoom, chatRoomId: roomId } = event;
      const isActiveRoom = roomId === selectedRoomIdRef.current;

      switch (event.__typename) {
        case "ChatMessageSentEvent": {
          if (!chatRoom) break;
          changeRooms((prev) => upsertRoom(prev, chatRoom, event.chatMessage));

          if (isActiveRoom) {
            dispatchToConversation(event);
          } else {
            setUnreadRoomIds((prev) => new Set(prev).add(roomId));
          }
          break;
        }

        case "ChatMessageUpdatedEvent":
        case "ChatMessageDeletedEvent": {
          if (!chatRoom) break;
          changeRooms((prev) => upsertRoom(prev, chatRoom, event.chatMessage));

          if (isActiveRoom) {
            dispatchToConversation(event);
          }
          break;
        }

        case "ChatRoomMemberAddedEvent": {
          if (event.member.user.id === currentUserId) {
            if (!chatRoom) break;
            changeRooms((prev) => upsertRoom(prev, chatRoom));
            setUnreadRoomIds((prev) => new Set(prev).add(roomId));
          } else if (isActiveRoom) {
            dispatchToConversation(event);
          }
          break;
        }

        case "ChatRoomMemberRemovedEvent": {
          if (event.userId === currentUserId) {
            changeRooms((prev) => prev.filter((e) => e.node.id !== roomId));
            if (isActiveRoom) {
              setSelectedRoomId(null);
              setMobileView("list");
            }
          } else if (isActiveRoom) {
            dispatchToConversation(event);
          }
          break;
        }
      }
    },
    [currentUserId, changeRooms, dispatchToConversation],
  );

  const handleReconnect = useCallback(() => {
    setReconnectCounter((c) => c + 1);
    void readAgain();
  }, [readAgain]);

  useChatSubscription({
    enabled: true,
    onEvent: handleChatEvent,
    onReconnect: handleReconnect,
  });

  const handleRoomSelect = (roomId: string) => {
    setSelectedRoomId(roomId);
    setMobileView("conversation");
    setUnreadRoomIds((prev) => {
      const next = new Set(prev);
      next.delete(roomId);
      return next;
    });
  };

  const handleRoomLastMessageUpdate = useCallback(
    (roomId: string, message: ChatMessagePreviewFragment) => {
      changeRooms((prev) => withLastMessage(prev, roomId, message));
    },
    [changeRooms],
  );

  const handleNewRoomCreated = (room: ChatRoomNode) => {
    changeRooms((prev) =>
      prev.some((e) => e.node.id === room.id)
        ? prev
        : [...prev, { node: room }],
    );
    setSelectedRoomId(room.id);
    setMobileView("conversation");
    setCreateDialogOpen(false);
  };

  return (
    <div className="flex h-full">
      <div
        className={`w-full shrink-0 border-r md:w-80 ${
          mobileView === "conversation" ? "hidden md:flex" : "flex"
        } flex-col`}
      >
        <ChatRoomList
          rooms={rooms}
          more={more}
          selectedRoomId={selectedRoomId}
          currentUserId={currentUserId}
          onSelectRoom={handleRoomSelect}
          onNewChatClick={() => setCreateDialogOpen(true)}
          unreadRoomIds={unreadRoomIds}
        />
      </div>

      <div
        className={`flex-1 ${
          mobileView === "list" ? "hidden md:flex" : "flex"
        } flex-col`}
      >
        {selectedRoomId ? (
          <ConversationView
            key={selectedRoomId}
            roomId={selectedRoomId}
            currentUserId={currentUserId}
            onBack={() => setMobileView("list")}
            onLastMessageUpdate={handleRoomLastMessageUpdate}
            subscribeToEvents={subscribeToConversationEvents}
            reconnectCounter={reconnectCounter}
          />
        ) : (
          <Empty className="border-none">
            <EmptyHeader>
              <EmptyMedia>
                <MessageSquarePlus className="h-12 w-12 text-muted-foreground/50" />
              </EmptyMedia>
              <EmptyDescription>{t("noConversation")}</EmptyDescription>
            </EmptyHeader>
          </Empty>
        )}
      </div>

      <CreateChatRoomDialog
        open={createDialogOpen}
        onOpenChange={setCreateDialogOpen}
        onRoomCreated={handleNewRoomCreated}
        currentUserId={currentUserId}
      />
    </div>
  );
}

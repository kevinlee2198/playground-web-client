"use client";

import { loadChatRooms } from "@/app/[locale]/chat/actions";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
} from "@/components/ui/empty";
import { useChatSubscription } from "@/hooks/use-chat-subscription";
import { usePathname, useRouter } from "@/i18n/navigation";
import type { PageInfo } from "@/lib/graphql-connection";
import type { ChatRoomListNode } from "@/lib/types/chat";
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

type RoomEntry = { node: ChatRoomListNode };

interface ChatLayoutProps {
  initialRooms: RoomEntry[];
  initialPageInfo: PageInfo;
  currentUser: { id: string };
  initialRoomId: string | null;
}

type MobileView = "list" | "conversation";

function withLastMessage(
  rooms: RoomEntry[],
  roomId: string,
  message: ChatMessagePreviewFragment,
): RoomEntry[] {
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
  rooms: RoomEntry[],
  room: ChatRoomEntryFragment,
): RoomEntry[] {
  const existing = rooms.find((e) => e.node.id === room.id);
  const node = existing
    ? { ...room, chatMessages: existing.node.chatMessages }
    : room;
  return [
    { node },
    ...rooms.filter((e) => e.node.id !== room.id),
  ];
}

export function ChatLayout({
  initialRooms,
  initialPageInfo,
  currentUser,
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

  const [rooms, setRooms] = useState<RoomEntry[]>(initialRooms);
  const [roomsPageInfo, setRoomsPageInfo] = useState<PageInfo>(initialPageInfo);
  const [isLoadingMoreRooms, setIsLoadingMoreRooms] = useState(false);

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
          setRooms((prev) =>
            upsertRoom(
              withLastMessage(prev, roomId, event.chatMessage),
              chatRoom,
            ),
          );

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
          setRooms((prev) =>
            upsertRoom(
              withLastMessage(prev, roomId, event.chatMessage),
              chatRoom,
            ),
          );

          if (isActiveRoom) {
            dispatchToConversation(event);
          }
          break;
        }

        case "ChatRoomMemberAddedEvent": {
          if (event.member.user.id === currentUser.id) {
            if (!chatRoom) break;
            setRooms((prev) => upsertRoom(prev, chatRoom));
            setUnreadRoomIds((prev) => new Set(prev).add(roomId));
          } else if (isActiveRoom) {
            dispatchToConversation(event);
          }
          break;
        }

        case "ChatRoomMemberRemovedEvent": {
          if (event.userId === currentUser.id) {
            setRooms((prev) => prev.filter((e) => e.node.id !== roomId));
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
    [currentUser.id, dispatchToConversation],
  );

  const handleReconnect = useCallback(async () => {
    const roomsResult = await loadChatRooms(20);
    if (roomsResult) {
      setRooms(roomsResult.edges);
      setRoomsPageInfo(roomsResult.pageInfo);
    }

    setReconnectCounter((c) => c + 1);
  }, []);

  useChatSubscription({
    enabled: true,
    onEvent: handleChatEvent,
    onReconnect: handleReconnect,
  });

  const loadMoreRooms = useCallback(async () => {
    if (!roomsPageInfo.hasNextPage || isLoadingMoreRooms) return;

    setIsLoadingMoreRooms(true);
    try {
      const result = await loadChatRooms(
        20,
        roomsPageInfo.endCursor || undefined,
      );
      if (result) {
        setRooms((prev) => [...prev, ...result.edges]);
        setRoomsPageInfo(result.pageInfo);
      }
    } catch (error) {
      console.error("Failed to load more chat rooms:", error);
    } finally {
      setIsLoadingMoreRooms(false);
    }
  }, [roomsPageInfo, isLoadingMoreRooms]);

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
      setRooms((prev) => withLastMessage(prev, roomId, message));
    },
    [],
  );

  const handleNewRoomCreated = (room: ChatRoomListNode) => {
    setRooms((prev) =>
      prev.some((e) => e.node.id === room.id)
        ? prev
        : [{ node: room }, ...prev],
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
          isLoadingMore={isLoadingMoreRooms}
          onLoadMore={loadMoreRooms}
          selectedRoomId={selectedRoomId}
          currentUserId={currentUser.id}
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
            currentUser={currentUser}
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
        currentUserId={currentUser.id}
      />
    </div>
  );
}

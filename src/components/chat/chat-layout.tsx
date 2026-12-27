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
import { getPathname } from "@/i18n/navigation";
import { focusHeading } from "@/lib/focus-heading";
import type { ChatEvent } from "@/lib/types/chat-event";
import { MessageSquarePlus } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { ChatRoomList, chatRowId } from "./chat-room-list";
import type {
  ChatMessagePreviewFragment,
  ChatRoomEntryFragment,
} from "./chat-room-list-item.generated";
import { ConversationView } from "./conversation-view";
import { CreateChatRoomDialog } from "./create-chat-room-dialog";

interface ChatLayoutProps {
  firstPage: ChatRoomsPage;
  currentUserId: string;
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

export function ChatLayout({ firstPage, currentUserId }: ChatLayoutProps) {
  const t = useTranslations("chat");
  const chatPath = getPathname({ href: "/chat", locale: useLocale() });
  const roomInAddress = useSearchParams().get("room") || null;

  const [selectedRoomId, setSelectedRoomId] = useState(roomInAddress);
  const [mobileView, setMobileView] = useState<MobileView>(
    roomInAddress ? "conversation" : "list",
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
    // Next shows an empty page after Back when the address was written on mount.
    if (selectedRoomIdRef.current === selectedRoomId) return;
    selectedRoomIdRef.current = selectedRoomId;

    // After Back, React keeps this page until a pending transition ends.
    if (window.location.pathname !== chatPath) return;
    window.history.replaceState(
      null,
      "",
      selectedRoomId ? `${chatPath}?room=${selectedRoomId}` : chatPath,
    );
  }, [selectedRoomId, chatPath]);

  const listId = useId();
  const conversationId = useId();
  const shownRef = useRef({ mobileView, selectedRoomId });
  useLayoutEffect(() => {
    const shown = shownRef.current;
    if (shown.mobileView === mobileView && shown.selectedRoomId === selectedRoomId) return;
    shownRef.current = { mobileView, selectedRoomId };

    const focused = document.activeElement;
    if (focused !== document.body && focused?.checkVisibility()) return;
    if (mobileView === "conversation") {
      focusHeading(conversationId);
    } else {
      const row = document.getElementById(chatRowId(selectedRoomId ?? ""));
      focusHeading(row?.id ?? listId);
    }
  }, [mobileView, selectedRoomId, listId, conversationId]);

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

  const removeRoom = useCallback(
    (roomId: string) => {
      changeRooms((prev) => prev.filter((e) => e.node.id !== roomId));
      if (roomId !== selectedRoomIdRef.current) return;
      setSelectedRoomId(null);
      setMobileView("list");
    },
    [changeRooms],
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
            removeRoom(roomId);
          } else if (isActiveRoom) {
            dispatchToConversation(event);
          }
          break;
        }
      }
    },
    [currentUserId, changeRooms, removeRoom, dispatchToConversation],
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
        id={listId}
        role="region"
        aria-label={t("conversations")}
        className={`w-full shrink-0 border-r outline-none md:w-80 ${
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
            id={conversationId}
            roomId={selectedRoomId}
            currentUserId={currentUserId}
            onBack={() => setMobileView("list")}
            onLeft={() => removeRoom(selectedRoomId)}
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

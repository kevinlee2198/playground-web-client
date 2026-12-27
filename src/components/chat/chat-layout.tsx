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
import {
  type ChatEvent,
  type ChatRoomEvent,
  useChatSubscription,
} from "@/hooks/use-chat-subscription";
import { getPathname } from "@/i18n/navigation";
import { focusHeading } from "@/lib/focus-heading";
import { isUserChatMessage } from "@/lib/types/chat-guards";
import { MessageSquarePlus } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { ChatRoomList, chatRowId } from "./chat-room-list";
import { ConversationView } from "./conversation-view";
import { CreateChatRoomDialog } from "./create-chat-room-dialog";
import { createUnsentByRoom } from "./unsent";

interface ChatLayoutProps {
  firstPage: ChatRoomsPage;
  currentUserId: string;
}

function withRoom(rooms: ChatRoomEdge[], room: ChatRoomNode): ChatRoomEdge[] {
  const entry = { node: room };
  return rooms.some(({ node }) => node.id === room.id)
    ? rooms.map((edge) => (edge.node.id === room.id ? entry : edge))
    : [...rooms, entry];
}

export function ChatLayout({ firstPage, currentUserId }: ChatLayoutProps) {
  const t = useTranslations("chat");
  const chatPath = getPathname({ href: "/chat", locale: useLocale() });
  const roomInAddress = useSearchParams().get("room") || null;

  const [selectedRoomId, setSelectedRoomId] = useState(roomInAddress);
  const [unsent] = useState(createUnsentByRoom);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);

  const { rooms, more, changeRooms, readAgain } = useChatRooms(firstPage);

  const conversationListenersRef = useRef(
    new Set<(event: ChatRoomEvent) => void>(),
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
  const shownRoomIdRef = useRef(selectedRoomId);
  useLayoutEffect(() => {
    const shownBefore = shownRoomIdRef.current;
    if (shownBefore === selectedRoomId) return;
    shownRoomIdRef.current = selectedRoomId;

    const focused = document.activeElement;
    if (focused !== document.body && focused?.checkVisibility()) return;
    if (selectedRoomId) {
      focusHeading(conversationId);
    } else {
      const row = document.getElementById(chatRowId(shownBefore ?? ""));
      focusHeading(row?.id ?? listId);
    }
  }, [selectedRoomId, listId, conversationId]);

  const dispatchToConversation = useCallback((event: ChatRoomEvent) => {
    conversationListenersRef.current.forEach((listener) => listener(event));
  }, []);

  const subscribeToConversationEvents = useCallback(
    (listener: (event: ChatRoomEvent) => void) => {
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
      if (roomId === selectedRoomIdRef.current) setSelectedRoomId(null);
      unsent.forget(roomId);
    },
    [changeRooms, unsent],
  );

  const handleChatEvent = useCallback(
    (event: ChatEvent) => {
      if (!("chatRoomId" in event)) return;
      const { chatRoom, chatRoomId } = event;
      if (!chatRoom) {
        removeRoom(chatRoomId);
        return;
      }
      changeRooms((prev) => withRoom(prev, chatRoom));

      const message = "chatMessage" in event ? event.chatMessage : null;
      const { replyTo } = unsent.of(chatRoomId);
      if (message && isUserChatMessage(message) && message.id === replyTo?.id) {
        unsent.change(chatRoomId, { replyTo: message });
      }

      if (chatRoomId === selectedRoomIdRef.current) dispatchToConversation(event);
    },
    [changeRooms, removeRoom, dispatchToConversation, unsent],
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

  const handleNewRoomCreated = (room: ChatRoomNode) => {
    changeRooms((prev) =>
      prev.some((e) => e.node.id === room.id)
        ? prev
        : [...prev, { node: room }],
    );
    setSelectedRoomId(room.id);
    setCreateDialogOpen(false);
  };

  return (
    <div className="flex h-full">
      <div
        id={listId}
        role="region"
        aria-label={t("conversations")}
        className={`w-full shrink-0 border-r outline-none md:w-80 ${
          selectedRoomId ? "hidden md:flex" : "flex"
        } flex-col`}
      >
        <ChatRoomList
          rooms={rooms}
          more={more}
          selectedRoomId={selectedRoomId}
          currentUserId={currentUserId}
          onSelectRoom={setSelectedRoomId}
          onNewChatClick={() => setCreateDialogOpen(true)}
        />
      </div>

      <div
        className={`flex-1 ${
          selectedRoomId ? "flex" : "hidden md:flex"
        } flex-col`}
      >
        {selectedRoomId ? (
          <ConversationView
            key={selectedRoomId}
            id={conversationId}
            roomId={selectedRoomId}
            currentUserId={currentUserId}
            unsent={unsent}
            onBack={() => setSelectedRoomId(null)}
            onLeft={() => removeRoom(selectedRoomId)}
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
      />
    </div>
  );
}

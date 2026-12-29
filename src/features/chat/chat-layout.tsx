"use client";

import type {
  ChatRoomEdge,
  ChatRoomNode,
  ChatRoomsPage,
} from "@/features/chat/reads/read-chat-rooms";
import { NotLive } from "@/components/playground/not-live";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
} from "@/components/ui/empty";
import { type ChatRoomEvent, useChatEvents } from "@/features/chat/use-chat-events";
import { useChatRooms } from "@/features/chat/use-chat-rooms";
import { useCurrentTabPress } from "@/hooks/use-current-tab-press";
import { getPathname } from "@/i18n/navigation";
import { focusHeading } from "@/lib/focus-heading";
import { isFocusLost } from "@/lib/focused-control";
import { MessageSquarePlus } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { ChatRoomList, chatRowId } from "./chat-room-list";
import { ConversationView } from "./conversation-view";
import { CreateChatRoomDialog } from "./create-chat-room-dialog";
import { NotUpToDate } from "./not-up-to-date";
import { createUnsentByRoom } from "./unsent";

interface ChatLayoutProps {
  firstPage: ChatRoomsPage;
  currentUserId: string;
}

const DOUBLE_TAP_MS = 500;

function withRoom(rooms: ChatRoomEdge[], room: ChatRoomNode): ChatRoomEdge[] {
  const entry = { node: room };
  return rooms.some(({ node }) => node.id === room.id)
    ? rooms.map((edge) => (edge.node.id === room.id ? entry : edge))
    : [...rooms, entry];
}

function roomInLocation() {
  return new URLSearchParams(window.location.search).get("room") || null;
}

function isMarkedOpenedFromList() {
  return window.history.state?.isOpenedFromList === true;
}

export function ChatLayout({ firstPage, currentUserId }: ChatLayoutProps) {
  const t = useTranslations("chat");
  const chatPath = getPathname({ href: "/chat", locale: useLocale() });
  const roomInAddress = useSearchParams().get("room") || null;

  const [selectedRoomId, setSelectedRoomId] = useState(roomInAddress);
  const [unsent] = useState(createUnsentByRoom);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const backPressedAtRef = useRef(-Infinity);

  const { rooms, more, listRead, changeRooms, readAgain: readListAgain } = useChatRooms(firstPage);
  const [reading, setReading] = useState(0);

  const conversationListenersRef = useRef(
    new Set<(event: ChatRoomEvent) => void>(),
  );

  const selectedRoomIdRef = useRef(selectedRoomId);
  const isOpenedFromListRef = useRef(false);
  useEffect(() => {
    const openBefore = selectedRoomIdRef.current;
    // Next shows an empty page after Back when the address was written on mount.
    if (openBefore === selectedRoomId) return;
    selectedRoomIdRef.current = selectedRoomId;

    // After Back, React keeps this page until a pending transition ends.
    if (window.location.pathname !== chatPath || roomInLocation() === selectedRoomId) return;

    const address = selectedRoomId ? `${chatPath}?room=${selectedRoomId}` : chatPath;
    if (openBefore) {
      window.history.replaceState({ isOpenedFromList: isOpenedFromListRef.current }, "", address);
    } else {
      isOpenedFromListRef.current = true;
      window.history.pushState({ isOpenedFromList: true }, "", address);
    }
  }, [selectedRoomId, chatPath]);

  useEffect(() => {
    isOpenedFromListRef.current = isMarkedOpenedFromList();
    const followAddress = () => {
      isOpenedFromListRef.current = isMarkedOpenedFromList();
      if (window.location.pathname === chatPath) setSelectedRoomId(roomInLocation());
    };
    window.addEventListener("popstate", followAddress);
    return () => {
      isOpenedFromListRef.current = false;
      window.removeEventListener("popstate", followAddress);
    };
  }, [chatPath]);

  // Next drops the mark in the history entry whenever it reads the page again.
  useEffect(() => {
    if (isOpenedFromListRef.current && !isMarkedOpenedFromList()) {
      window.history.replaceState({ isOpenedFromList: true }, "");
    }
  }, [firstPage]);

  const listId = useId();
  const conversationId = useId();
  const shownRoomIdRef = useRef(selectedRoomId);
  useLayoutEffect(() => {
    const shownBefore = shownRoomIdRef.current;
    if (shownBefore === selectedRoomId) return;
    shownRoomIdRef.current = selectedRoomId;

    if (!isFocusLost() && document.activeElement?.checkVisibility()) return;
    if (selectedRoomId) {
      focusHeading(conversationId);
    } else {
      const row = document.getElementById(chatRowId(shownBefore ?? ""));
      focusHeading(row?.id ?? listId);
    }
  }, [selectedRoomId, listId, conversationId]);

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

  const readAgain = () => {
    setReading((count) => count + 1);
    void readListAgain();
  };

  const takeOffTheList = (roomId: string) => {
    changeRooms((prev) => prev.filter((e) => e.node.id !== roomId));
    unsent.forget(roomId);
  };

  const closeRoom = () => {
    if (isOpenedFromListRef.current) {
      isOpenedFromListRef.current = false;
      window.history.back();
    } else {
      setSelectedRoomId(null);
    }
  };

  const pressBack = () => {
    backPressedAtRef.current = performance.now();
    closeRoom();
  };

  const pressNewChat = () => {
    const isDoubleTapOnBack = performance.now() - backPressedAtRef.current < DOUBLE_TAP_MS;
    if (!isDoubleTapOnBack) setCreateDialogOpen(true);
  };

  useCurrentTabPress(() => {
    const isListOnScreen = document.getElementById(listId)?.checkVisibility();
    if (!isListOnScreen) closeRoom();
  });

  const removeRoom = (roomId: string) => {
    takeOffTheList(roomId);
    if (roomId === selectedRoomIdRef.current) closeRoom();
  };

  const handleRoomEvent = (event: ChatRoomEvent) => {
    const { chatRoom, chatRoomId } = event;
    if (!chatRoom) {
      removeRoom(chatRoomId);
      return;
    }
    changeRooms((prev) => withRoom(prev, chatRoom));

    if ("chatMessage" in event && event.chatMessage) {
      unsent.updateReply(chatRoomId, event.chatMessage);
    }

    if (chatRoomId === selectedRoomIdRef.current) {
      conversationListenersRef.current.forEach((listener) => listener(event));
    }
  };

  const liveState = useChatEvents({ onStart: readAgain, onRoomEvent: handleRoomEvent });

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
    <div className="flex h-full flex-col">
      <NotLive
        state={liveState}
        isSignedIn
        className="short-window:mb-0 short-window:py-0 short-window:*:min-h-0"
      />

      <div className="flex min-h-0 flex-1">
        <div
          id={listId}
          role="region"
          aria-label={t("conversations")}
          className={`w-full shrink-0 border-r outline-none md:w-80 ${
            selectedRoomId ? "hidden md:flex" : "flex"
          } flex-col`}
        >
          {listRead.failure && !selectedRoomId ? (
            <NotUpToDate
              headingId={listId}
              onRetry={readAgain}
              isLoading={listRead.isReading}
              failure={listRead.failure}
            />
          ) : null}
          <div className="min-h-0 flex-1">
            <ChatRoomList
              rooms={rooms}
              more={more}
              selectedRoomId={selectedRoomId}
              currentUserId={currentUserId}
              onSelectRoom={setSelectedRoomId}
              onNewChatClick={pressNewChat}
            />
          </div>
        </div>

        <div
          className={`min-w-0 flex-1 ${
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
              onBack={pressBack}
              onLeft={() => removeRoom(selectedRoomId)}
              onGone={() => takeOffTheList(selectedRoomId)}
              onReadAgain={readAgain}
              subscribeToEvents={subscribeToConversationEvents}
              reading={reading}
              listRead={listRead}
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
      </div>

      <CreateChatRoomDialog
        open={createDialogOpen}
        onOpenChange={setCreateDialogOpen}
        onRoomCreated={handleNewRoomCreated}
      />
    </div>
  );
}

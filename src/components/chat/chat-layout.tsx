"use client";

import { loadChatRoom, loadChatRooms } from "@/app/[locale]/chat/actions";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
} from "@/components/ui/empty";
import { useChatSubscription } from "@/hooks/use-chat-subscription";
import { usePathname, useRouter } from "@/i18n/navigation";
import type { Edge, PageInfo } from "@/lib/graphql-connection";
import type {
  ChatMessageNode,
  ChatRoomDetailNode,
  ChatRoomListNode,
  ChatRoomMemberNode,
  ChatUser,
} from "@/lib/types/chat";
import type { ChatEvent } from "@/lib/types/chat-event";
import { MessageSquarePlus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import { ChatRoomList } from "./chat-room-list";
import { ConversationView } from "./conversation-view";
import { CreateChatRoomDialog } from "./create-chat-room-dialog";
import { MemberListPanel } from "./member-list-panel";

interface ChatLayoutProps {
  initialRooms: Edge<ChatRoomListNode>[];
  initialPageInfo: PageInfo;
  currentUser: ChatUser;
  initialRoomId: string | null;
}

type MobileView = "list" | "conversation";

type RoomListEvent =
  | { type: "upsert"; room: ChatRoomListNode }
  | { type: "remove"; roomId: string }
  | { type: "replace"; rooms: Edge<ChatRoomListNode>[]; pageInfo: PageInfo };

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
  const [memberPanelOpen, setMemberPanelOpen] = useState(false);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);

  const [activeRoom, setActiveRoom] = useState<ChatRoomDetailNode | null>(null);
  const [activeRoomMembers, setActiveRoomMembers] = useState<
    Edge<ChatRoomMemberNode>[]
  >([]);

  const [newRoom, setNewRoom] = useState<ChatRoomListNode | null>(null);

  const [lastMessageUpdate, setLastMessageUpdate] = useState<{
    roomId: string;
    message: ChatMessageNode;
  } | null>(null);

  const [unreadRoomIds, setUnreadRoomIds] = useState<Set<string>>(new Set());
  const [incomingEventVersion, setIncomingEventVersion] = useState(0);
  const incomingEventRef = useRef<ChatEvent | null>(null);
  const [reconnectCounter, setReconnectCounter] = useState(0);
  const [roomListEvent, setRoomListEvent] = useState<RoomListEvent | null>(
    null,
  );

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
    incomingEventRef.current = event;
    setIncomingEventVersion((v) => v + 1);
  }, []);

  const getIncomingEvent = useCallback(() => incomingEventRef.current, []);

  const handleChatEvent = useCallback(
    (event: ChatEvent) => {
      const roomId = event.chatRoom.id;
      const isActiveRoom = roomId === selectedRoomIdRef.current;

      switch (event.__typename) {
        case "ChatMessageSentEvent": {
          setRoomListEvent({ type: "upsert", room: event.chatRoom });
          setLastMessageUpdate({ roomId, message: event.chatMessage });

          if (isActiveRoom) {
            dispatchToConversation(event);
          } else {
            setUnreadRoomIds((prev) => new Set(prev).add(roomId));
          }
          break;
        }

        case "ChatMessageUpdatedEvent":
        case "ChatMessageDeletedEvent": {
          setRoomListEvent({ type: "upsert", room: event.chatRoom });
          setLastMessageUpdate({ roomId, message: event.chatMessage });

          if (isActiveRoom) {
            dispatchToConversation(event);
          }
          break;
        }

        case "ChatRoomMemberAddedEvent": {
          if (event.member.user.id === currentUser.id) {
            setRoomListEvent({ type: "upsert", room: event.chatRoom });
            setUnreadRoomIds((prev) => new Set(prev).add(roomId));
          } else if (isActiveRoom) {
            setActiveRoomMembers((prev) => {
              if (roomId !== selectedRoomIdRef.current) return prev;
              if (prev.some((e) => e.node.id === event.member.id)) return prev;
              return [...prev, { cursor: event.member.id, node: event.member }];
            });
          }
          break;
        }

        case "ChatRoomMemberRemovedEvent": {
          if (event.userId === currentUser.id) {
            setRoomListEvent({ type: "remove", roomId });
            if (isActiveRoom) {
              setSelectedRoomId(null);
              setMobileView("list");
            }
          } else if (isActiveRoom) {
            setActiveRoomMembers((prev) => {
              if (roomId !== selectedRoomIdRef.current) return prev;
              return prev.filter((e) => e.node.user.id !== event.userId);
            });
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
      setRoomListEvent({
        type: "replace",
        rooms: roomsResult.edges,
        pageInfo: roomsResult.pageInfo,
      });
    }

    setReconnectCounter((c) => c + 1);
  }, []);

  useChatSubscription({
    enabled: true,
    onEvent: handleChatEvent,
    onReconnect: handleReconnect,
  });

  const handleRoomSelect = (roomId: string) => {
    setSelectedRoomId(roomId);
    setMobileView("conversation");
    setMemberPanelOpen(false);
    setUnreadRoomIds((prev) => {
      const next = new Set(prev);
      next.delete(roomId);
      return next;
    });
  };

  const handleBack = () => {
    setMobileView("list");
    setMemberPanelOpen(false);
  };

  const handleRoomLastMessageUpdate = useCallback(
    (roomId: string, message: ChatMessageNode) => {
      setLastMessageUpdate({ roomId, message });
    },
    [],
  );

  const handleNewRoomCreated = (room: ChatRoomListNode) => {
    setNewRoom(room);
    setSelectedRoomId(room.id);
    setMobileView("conversation");
    setCreateDialogOpen(false);
  };

  const handleToggleMembers = () => {
    setMemberPanelOpen((prev) => !prev);
  };

  const handleRoomLoaded = useCallback((room: ChatRoomDetailNode) => {
    setActiveRoom(room);
    setActiveRoomMembers(room.members.edges);
  }, []);

  const refreshActiveRoom = useCallback(async () => {
    const id = selectedRoomIdRef.current;
    if (!id) return;
    const room = await loadChatRoom(id);
    if (room && id === selectedRoomIdRef.current) handleRoomLoaded(room);
  }, [handleRoomLoaded]);

  const handleMembersChange = useCallback(
    (members: Edge<ChatRoomMemberNode>[]) => {
      setActiveRoomMembers(members);
    },
    [],
  );

  return (
    <div className="flex h-full">
      <div
        className={`w-full shrink-0 border-r md:w-80 ${
          mobileView === "conversation" ? "hidden md:flex" : "flex"
        } flex-col`}
      >
        <ChatRoomList
          initialRooms={initialRooms}
          initialPageInfo={initialPageInfo}
          selectedRoomId={selectedRoomId}
          currentUserId={currentUser.id}
          onSelectRoom={handleRoomSelect}
          onNewChatClick={() => setCreateDialogOpen(true)}
          newRoom={newRoom}
          lastMessageUpdate={lastMessageUpdate}
          roomListEvent={roomListEvent}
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
            roomId={selectedRoomId}
            currentUser={currentUser}
            onBack={handleBack}
            onToggleMembers={handleToggleMembers}
            onLastMessageUpdate={handleRoomLastMessageUpdate}
            onRoomLoaded={handleRoomLoaded}
            incomingEventVersion={incomingEventVersion}
            getIncomingEvent={getIncomingEvent}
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

      {activeRoom && selectedRoomId && (
        <MemberListPanel
          open={memberPanelOpen}
          onOpenChange={setMemberPanelOpen}
          roomId={selectedRoomId}
          members={activeRoomMembers}
          currentUserId={currentUser.id}
          isDirectMessage={activeRoom.__typename === "DirectMessageChatRoom"}
          onMembersChange={handleMembersChange}
          viewerCan={activeRoom.viewerCan}
          onRoomRefresh={refreshActiveRoom}
          currentUserRole={
            activeRoomMembers.find(
              (edge) => edge.node.user.id === currentUser.id,
            )?.node.role ?? null
          }
        />
      )}
    </div>
  );
}

"use client";

import { useSession } from "@/lib/auth-client";
import { stayLive } from "@/lib/graphql/stay-live";
import { getGraphQLWsClient } from "@/lib/graphql/ws-client";
import { useEffect, useState } from "react";
import { UnreadChatsDocument, type UnreadChatsSubscription } from "./unread-chats.generated";

type ChatEvent = UnreadChatsSubscription["chatEvents"];

function isReadOnArrival(event: ChatEvent): boolean {
  return (
    event.__typename === "ChatMessageSentEvent" &&
    document.visibilityState === "visible" &&
    new URLSearchParams(window.location.search).get("room") === event.chatRoomId
  );
}

export function useUnreadChats(): number {
  const { data: session } = useSession();
  const person = session?.subject ?? null;
  const sessionId = session?.session.id;
  const [unread, setUnread] = useState({ sessionId, count: 0 });

  useEffect(() => {
    if (!sessionId) return;
    return stayLive(getGraphQLWsClient(person), UnreadChatsDocument, {
      next: ({ chatEvents }) => {
        if (isReadOnArrival(chatEvents)) return;
        setUnread({ sessionId, count: chatEvents.unreadChatRoomCount });
      },
    });
  }, [person, sessionId]);

  return unread.sessionId === sessionId ? unread.count : 0;
}

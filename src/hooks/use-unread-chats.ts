"use client";

import { useSession } from "@/lib/auth-client";
import { stayLive } from "@/lib/graphql/stay-live";
import { getGraphQLWsClient } from "@/lib/graphql/ws-client";
import { useEffect, useState } from "react";
import { UnreadChatsDocument, type UnreadChatsSubscription } from "./unread-chats.generated";

type ChatEvent = UnreadChatsSubscription["chatEvents"];

const READ_WITHIN_MS = 5_000;

function isInChatOnScreen(event: ChatEvent): boolean {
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
    let showTimer: ReturnType<typeof setTimeout> | undefined;
    const leave = stayLive(getGraphQLWsClient(person), UnreadChatsDocument, {
      next: ({ chatEvents }) => {
        const show = () => setUnread({ sessionId, count: chatEvents.unreadChatRoomCount });
        clearTimeout(showTimer);
        if (isInChatOnScreen(chatEvents)) showTimer = setTimeout(show, READ_WITHIN_MS);
        else show();
      },
    });
    return () => {
      clearTimeout(showTimer);
      leave();
    };
  }, [person, sessionId]);

  return unread.sessionId === sessionId ? unread.count : 0;
}

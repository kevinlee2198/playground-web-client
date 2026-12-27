"use client";

import { usePageSubject } from "@/components/auth/page-person";
import { type LiveState, subscribeLive } from "@/lib/graphql/subscribe-live";
import { getGraphQLWsClient } from "@/lib/graphql/ws-client";
import { useEffect, useEffectEvent, useState } from "react";
import { ChatEventsDocument, type ChatEventsSubscription } from "./chat-events.generated";

export type ChatEvent = ChatEventsSubscription["chatEvents"];
export type ChatRoomEvent = Extract<ChatEvent, { chatRoomId: string }>;

interface ChatEventHandlers {
  onStart: () => void;
  onRoomEvent: (event: ChatRoomEvent) => void;
}

export function useChatEvents({ onStart, onRoomEvent }: ChatEventHandlers): LiveState {
  const person = usePageSubject();
  const [liveState, setLiveState] = useState<LiveState>({ status: "connecting" });

  const receive = useEffectEvent((event: ChatEvent) => {
    if (event.__typename === "ChatEventsStartedEvent") onStart();
    else onRoomEvent(event);
  });

  useEffect(
    () =>
      subscribeLive(
        getGraphQLWsClient(person),
        ChatEventsDocument,
        {},
        {
          next: ({ data }) => {
            if (data) receive(data.chatEvents);
          },
          onState: setLiveState,
        },
      ),
    [person],
  );

  return liveState;
}

"use client";

import { Marker, MarkerContent } from "@/components/ui/marker";
import type { SystemChatMessage } from "@/features/chat/chat-guards";
import { useTranslations } from "next-intl";

interface SystemMessageBubbleProps {
  message: SystemChatMessage;
}

export function SystemMessageBubble({ message }: SystemMessageBubbleProps) {
  const t = useTranslations("chat.systemMessage");

  return (
    <Marker className="justify-center py-2">
      <MarkerContent className="text-center italic">
        {t.has(message.__typename)
          ? t(message.__typename, { name: message.member.displayName })
          : null}
      </MarkerContent>
    </Marker>
  );
}

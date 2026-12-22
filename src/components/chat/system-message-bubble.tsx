"use client";

import { Marker, MarkerContent } from "@/components/ui/marker";
import type { SystemChatMessageNode } from "@/lib/types/chat";
import { useTranslations } from "next-intl";

interface SystemMessageBubbleProps {
  message: SystemChatMessageNode;
}

export function SystemMessageBubble({ message }: SystemMessageBubbleProps) {
  const t = useTranslations("chat.systemMessage");

  return (
    <Marker className="justify-center py-2">
      <MarkerContent className="flex-none italic">
        {t.has(message.__typename)
          ? t(message.__typename, { name: message.member.displayName })
          : null}
      </MarkerContent>
    </Marker>
  );
}

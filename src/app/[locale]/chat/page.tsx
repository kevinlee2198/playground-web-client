import { loadChatRooms } from "@/app/api/read/chat-rooms/load-chat-rooms";
import { loadViewerId } from "@/components/auth/load-viewer-id";
import { ChatLayout } from "@/components/chat/chat-layout";
import { pageFor } from "@/components/playground/page-for";
import { PageNotLoaded } from "@/components/playground/page-not-loaded";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Chat | Playground",
  description: "Chat with people you follow",
  robots: { index: false },
};

export default function ChatPage() {
  return pageFor("person", renderChat);
}

async function renderChat() {
  const [viewerId, rooms] = await Promise.all([loadViewerId(), loadChatRooms({})]);

  if (viewerId.kind !== "loaded" || rooms.kind !== "loaded") return <PageNotLoaded />;

  return (
    <div className="h-[calc(100dvh-8rem)] overflow-hidden lg:h-[calc(100dvh-6.5rem)]">
      <ChatLayout firstPage={rooms.data} currentUserId={viewerId.data} />
    </div>
  );
}

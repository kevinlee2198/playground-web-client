import { ChatRoomsDocument } from "@/app/api/read/chat-rooms/chat-rooms.generated";
import { ChatLayout } from "@/components/chat/chat-layout";
import { pageFor } from "@/components/playground/page-for";
import { PageNotLoaded } from "@/components/playground/page-not-loaded";
import { readFor } from "@/lib/graphql/read-for";
import type { Metadata } from "next";
import { ChatViewerDocument } from "./chat-viewer.generated";

export const metadata: Metadata = {
  title: "Chat | Playground",
  description: "Chat with people you follow",
  robots: { index: false },
};

export default function ChatPage() {
  return pageFor("person", renderChat);
}

async function renderChat() {
  const [viewer, rooms] = await Promise.all([
    readFor("person", ChatViewerDocument, {}, ({ me }) => me),
    readFor("person", ChatRoomsDocument, {}, ({ chatRooms }) => chatRooms),
  ]);

  if (viewer.kind !== "loaded" || rooms.kind !== "loaded") return <PageNotLoaded />;

  return (
    <div className="h-[calc(100dvh-8rem)] overflow-hidden lg:h-[calc(100dvh-6.5rem)]">
      <ChatLayout firstPage={rooms.data} currentUserId={viewer.data.id} />
    </div>
  );
}

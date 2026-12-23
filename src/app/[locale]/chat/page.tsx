import { ChatLayout } from "@/components/chat/chat-layout";
import { pageFor } from "@/components/playground/page-for";
import { authQuery } from "@/lib/graphql-request";
import type { Metadata } from "next";
import { loadChatRooms } from "./actions";

export const metadata: Metadata = {
  title: "Chat | Playground",
  description: "Chat with people you follow",
  robots: { index: false },
};

interface PageProps {
  searchParams: Promise<{ room?: string }>;
}

export default function ChatPage({ searchParams }: PageProps) {
  return pageFor("person", () => renderChat(searchParams));
}

async function renderChat(searchParams: PageProps["searchParams"]) {
  const { room } = await searchParams;

  const userResponse = await authQuery({
    me: {
      id: true,
      firstName: true,
      lastName: true,
      displayName: true,
    },
  });

  const currentUser = userResponse.data?.me;

  if (!currentUser) {
    return (
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="rounded-lg border border-destructive bg-destructive/10 p-6 text-center">
          <p className="text-lg font-semibold text-destructive">
            Failed to load user profile
          </p>
          <p className="mt-2 text-sm text-muted-foreground">
            Please try refreshing the page
          </p>
        </div>
      </main>
    );
  }

  const chatRoomsData = await loadChatRooms(20);

  if (!chatRoomsData) {
    return (
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="rounded-lg border border-destructive bg-destructive/10 p-6 text-center">
          <p className="text-lg font-semibold text-destructive">
            Failed to load chat rooms
          </p>
          <p className="mt-2 text-sm text-muted-foreground">
            Please try refreshing the page
          </p>
        </div>
      </main>
    );
  }

  const initialRoomId = room || null;

  return (
    <div className="h-[calc(100dvh-8rem)] overflow-hidden lg:h-[calc(100dvh-6.5rem)]">
      <ChatLayout
        initialRooms={chatRoomsData.edges}
        initialPageInfo={chatRoomsData.pageInfo}
        currentUser={{
          id: currentUser.id,
          firstName: currentUser.firstName,
          lastName: currentUser.lastName,
          displayName: currentUser.displayName,
        }}
        initialRoomId={initialRoomId}
      />
    </div>
  );
}

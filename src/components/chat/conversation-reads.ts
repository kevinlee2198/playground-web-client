import type { MessagesAnswer } from "@/app/api/chat/rooms/[id]/messages/route";
import type { ChatRoomAnswer } from "@/app/api/chat/rooms/[id]/route";

async function read<TAnswer>(path: string, signal?: AbortSignal): Promise<TAnswer> {
  const response = await fetch(path, { signal });
  if (!response.ok) throw new Error(`The answer has status ${response.status}`);
  return response.json();
}

function roomPath(roomId: string) {
  return `/api/chat/rooms/${encodeURIComponent(roomId)}`;
}

export function readChatRoom(roomId: string, signal?: AbortSignal) {
  return read<ChatRoomAnswer>(roomPath(roomId), signal);
}

export function readMessages(
  roomId: string,
  { before, signal }: { before?: string; signal?: AbortSignal } = {},
) {
  const query = before ? `?${new URLSearchParams({ before })}` : "";
  return read<MessagesAnswer>(`${roomPath(roomId)}/messages${query}`, signal);
}

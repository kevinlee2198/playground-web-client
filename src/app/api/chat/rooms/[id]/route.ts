import { loadChatRoom } from "@/app/[locale]/chat/actions";

export type ChatRoomAnswer = Awaited<ReturnType<typeof loadChatRoom>>;

export async function GET(_request: Request, { params }: RouteContext<"/api/chat/rooms/[id]">) {
  const { id } = await params;
  return Response.json(await loadChatRoom(id), { headers: { "Cache-Control": "no-store" } });
}

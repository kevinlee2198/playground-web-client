import { loadMessages } from "@/app/[locale]/chat/actions";
import type { NextRequest } from "next/server";

export type MessagesAnswer = Awaited<ReturnType<typeof loadMessages>>;

const PAGE_SIZE = 25;

export async function GET(
  request: NextRequest,
  { params }: RouteContext<"/api/chat/rooms/[id]/messages">,
) {
  const { id } = await params;
  const before = request.nextUrl.searchParams.get("before") ?? undefined;
  return Response.json(await loadMessages(id, PAGE_SIZE, before), {
    headers: { "Cache-Control": "no-store" },
  });
}

import type { MessagesAnswer } from "@/app/api/chat/rooms/[id]/messages/route";
import type { Edge, PageInfo } from "@/lib/graphql-connection";
import type { ChatMessageNode } from "@/lib/types/chat";
import { isUserChatMessage } from "@/lib/types/chat-guards";

export type MessagesPage = NonNullable<MessagesAnswer>;

export interface MessageThread {
  edges: Edge<ChatMessageNode>[];
  pageInfo: PageInfo | null;
  changedOutside: ReadonlyMap<string, ChatMessageNode>;
}

export const EMPTY_THREAD: MessageThread = {
  edges: [],
  pageInfo: null,
  changedOutside: new Map(),
};

function versionOf(message: ChatMessageNode): number {
  if (!isUserChatMessage(message)) return 0;
  if (message.deletedDate) return Infinity;
  return message.updatedDate ? Date.parse(message.updatedDate) : 0;
}

function newerMessage(
  held: ChatMessageNode | undefined,
  incoming: ChatMessageNode,
): ChatMessageNode {
  return held && versionOf(held) > versionOf(incoming) ? held : incoming;
}

function byDate({ node: a }: Edge<ChatMessageNode>, { node: b }: Edge<ChatMessageNode>) {
  return (
    Date.parse(a.createdDate) - Date.parse(b.createdDate) ||
    a.id.localeCompare(b.id, undefined, { numeric: true })
  );
}

export function mergeMessages(
  thread: MessageThread,
  incoming: Edge<ChatMessageNode>[],
): MessageThread {
  const byId = new Map(thread.edges.map((edge) => [edge.node.id, edge]));
  for (const edge of incoming) {
    const { id } = edge.node;
    const held = byId.get(id)?.node ?? thread.changedOutside.get(id);
    byId.set(id, { ...edge, node: newerMessage(held, edge.node) });
  }
  return { ...thread, edges: [...byId.values()].sort(byDate) };
}

export function mergeNewestPage(thread: MessageThread, page: MessagesPage): MessageThread {
  const merged = mergeMessages(thread, page.edges);
  return { ...merged, pageInfo: thread.pageInfo ?? page.pageInfo };
}

export function mergeOlderPage(thread: MessageThread, page: MessagesPage): MessageThread {
  return { ...mergeMessages(thread, page.edges), pageInfo: page.pageInfo };
}

export function restartFromPage(thread: MessageThread, page: MessagesPage): MessageThread {
  const start = Date.parse(page.edges[0].node.createdDate);
  const edges = thread.edges.filter(({ node }) => Date.parse(node.createdDate) >= start);
  return { ...mergeMessages({ ...thread, edges }, page.edges), pageInfo: page.pageInfo };
}

export function mergeChange(thread: MessageThread, message: ChatMessageNode): MessageThread {
  const shown = thread.edges.find(({ node }) => node.id === message.id);
  if (shown) return mergeMessages(thread, [{ ...shown, node: message }]);
  const held = thread.changedOutside.get(message.id);
  const changedOutside = new Map(thread.changedOutside);
  return { ...thread, changedOutside: changedOutside.set(message.id, newerMessage(held, message)) };
}

export function changeShown(
  thread: MessageThread,
  messageId: string,
  change: (message: ChatMessageNode) => ChatMessageNode,
): MessageThread {
  const shown = thread.edges.find(({ node }) => node.id === messageId);
  return shown ? mergeChange(thread, change(shown.node)) : thread;
}

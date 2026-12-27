import type { ChatMessagesPage } from "@/app/api/read/chat-messages/read-chat-messages";
import { isUserChatMessage } from "@/lib/types/chat-guards";
import type { ChatMessageFragment } from "./message-list.generated";

type MessageEntry = { node: ChatMessageFragment };

export interface MessageThread {
  edges: MessageEntry[];
  pageInfo: ChatMessagesPage["pageInfo"] | null;
  changedOutside: ReadonlyMap<string, ChatMessageFragment>;
}

export const EMPTY_THREAD: MessageThread = {
  edges: [],
  pageInfo: null,
  changedOutside: new Map(),
};

function versionOf(message: ChatMessageFragment): number {
  if (!isUserChatMessage(message)) return 0;
  if (message.deletedDate) return Infinity;
  return message.updatedDate ? Date.parse(message.updatedDate) : 0;
}

export function newerMessage<TMessage extends ChatMessageFragment>(
  held: TMessage | undefined,
  incoming: TMessage,
): TMessage {
  return held && versionOf(held) > versionOf(incoming) ? held : incoming;
}

function byDate({ node: a }: MessageEntry, { node: b }: MessageEntry) {
  return (
    Date.parse(a.createdDate) - Date.parse(b.createdDate) ||
    a.id.localeCompare(b.id, undefined, { numeric: true })
  );
}

export function laterMessage(
  held: ChatMessageFragment | null,
  incoming: ChatMessageFragment,
): ChatMessageFragment {
  return held && byDate({ node: held }, { node: incoming }) > 0 ? held : incoming;
}

export function mergeMessages(
  thread: MessageThread,
  incoming: MessageEntry[],
): MessageThread {
  const byId = new Map(thread.edges.map((edge) => [edge.node.id, edge]));
  for (const edge of incoming) {
    const { id } = edge.node;
    const held = byId.get(id)?.node ?? thread.changedOutside.get(id);
    byId.set(id, { ...edge, node: newerMessage(held, edge.node) });
  }
  return { ...thread, edges: [...byId.values()].sort(byDate) };
}

export function mergeNewestPage(thread: MessageThread, page: ChatMessagesPage): MessageThread {
  const merged = mergeMessages(thread, page.edges);
  return { ...merged, pageInfo: thread.pageInfo ?? page.pageInfo };
}

export function mergeOlderPage(thread: MessageThread, page: ChatMessagesPage): MessageThread {
  return { ...mergeMessages(thread, page.edges), pageInfo: page.pageInfo };
}

export function restartFromPage(thread: MessageThread, page: ChatMessagesPage): MessageThread {
  const start = Date.parse(page.edges[0].node.createdDate);
  const edges = thread.edges.filter(({ node }) => Date.parse(node.createdDate) >= start);
  return { ...mergeMessages({ ...thread, edges }, page.edges), pageInfo: page.pageInfo };
}

export function mergeChange(thread: MessageThread, message: ChatMessageFragment): MessageThread {
  const shown = thread.edges.find(({ node }) => node.id === message.id);
  if (shown) return mergeMessages(thread, [{ ...shown, node: message }]);
  const held = thread.changedOutside.get(message.id);
  const changedOutside = new Map(thread.changedOutside);
  return { ...thread, changedOutside: changedOutside.set(message.id, newerMessage(held, message)) };
}

export function changeShown(
  thread: MessageThread,
  messageId: string,
  change: (message: ChatMessageFragment) => ChatMessageFragment,
): MessageThread {
  const shown = thread.edges.find(({ node }) => node.id === messageId);
  return shown ? mergeChange(thread, change(shown.node)) : thread;
}

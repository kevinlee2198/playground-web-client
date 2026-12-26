import {
  EMPTY_THREAD,
  mergeChange,
  mergeMessages,
  mergeNewestPage,
  mergeOlderPage,
  type MessageThread,
  restartFromPage,
} from "@/components/chat/message-thread";
import type { ChatMessage_TextChatMessage_Fragment } from "@/components/chat/message-list.generated";
import type { PageInfo } from "@/lib/graphql-connection";
import { describe, expect, it } from "vitest";

function message(
  id: string,
  minute: number,
  changes: Partial<ChatMessage_TextChatMessage_Fragment> = {},
): ChatMessage_TextChatMessage_Fragment {
  return {
    __typename: "TextChatMessage",
    id,
    createdDate: `2026-01-01T10:${String(minute).padStart(2, "0")}:00Z`,
    user: { id: "1", firstName: null, lastName: null, displayName: "Ada" },
    updatedDate: null,
    deletedDate: null,
    replyTo: null,
    content: "first",
    ...changes,
  };
}

function page(messages: ChatMessage_TextChatMessage_Fragment[], startCursor = "start") {
  const pageInfo = { hasPreviousPage: true, startCursor } as PageInfo;
  return { edges: messages.map((node) => ({ cursor: node.id, node })), pageInfo };
}

function ids(thread: MessageThread) {
  return thread.edges.map(({ node }) => node.id);
}

function orders<T>(items: T[]): T[][] {
  if (items.length < 2) return [items];
  return items.flatMap((item, i) =>
    orders(items.filter((_, j) => j !== i)).map((rest) => [item, ...rest]),
  );
}

const edit = message("1", 1, { content: "second", updatedDate: "2026-01-01T11:00:00Z" });
const laterEdit = message("1", 1, { content: "third", updatedDate: "2026-01-01T12:00:00Z" });
const deletion = message("1", 1, { content: null, deletedDate: "2025-01-01T00:00:00Z" });

describe("message versions", () => {
  it.each([
    ["the latest edit", [edit, laterEdit], laterEdit],
    ["a deletion, whatever its date", [edit, laterEdit, deletion], deletion],
  ])("ends with %s in every order of reads and events", (_, changes, newest) => {
    const writes = [
      (thread: MessageThread) => mergeNewestPage(thread, page([message("1", 1)])),
      (thread: MessageThread) => mergeOlderPage(thread, page([edit])),
      ...changes.map((change) => (thread: MessageThread) => mergeChange(thread, change)),
    ];

    for (const order of orders(writes)) {
      const thread = order.reduce((held, write) => write(held), EMPTY_THREAD);
      expect(thread.edges.map(({ node }) => node)).toEqual([newest]);
    }
  });

  it("does not add a changed message that is outside the thread", () => {
    expect(mergeChange(EMPTY_THREAD, edit).edges).toEqual([]);
  });
});

describe("message window", () => {
  const shown = mergeNewestPage(EMPTY_THREAD, page([message("2", 2), message("3", 3)], "two"));

  it("keeps older history and adds new messages in date order", () => {
    const thread = mergeNewestPage(shown, page([message("4", 4), message("3", 3)], "three"));

    expect(ids(thread)).toEqual(["2", "3", "4"]);
    expect(thread.pageInfo?.startCursor).toBe("two");
  });

  it("puts an older page before the thread, by id within the same instant", () => {
    const thread = mergeOlderPage(
      mergeMessages(EMPTY_THREAD, page([message("10", 2)]).edges),
      page([message("9", 2), message("1", 1)], "one"),
    );

    expect(ids(thread)).toEqual(["1", "9", "10"]);
    expect(thread.pageInfo?.startCursor).toBe("one");
  });

  it("starts again from a page, keeping only what is not older", () => {
    const held = mergeMessages(shown, page([message("7", 7)]).edges);
    const thread = restartFromPage(held, page([message("5", 5), message("6", 6)], "five"));

    expect(ids(thread)).toEqual(["5", "6", "7"]);
    expect(thread.pageInfo?.startCursor).toBe("five");
  });
});

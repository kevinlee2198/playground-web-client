import { describe, it, expect } from "vitest";
import {
  buildThreadItems,
  classifyDayLabel,
  hasReconnectGap,
  localDayKey,
  reconcileMessages,
} from "@/components/chat/chat-thread-utils";
import type { Edge } from "@/lib/graphql-connection";
import type {
  ChatMessageNode,
  ChatUser,
  MemberJoinedChatMessageNode,
  TextChatMessageNode,
} from "@/lib/types/chat";

function user(id: string): ChatUser {
  return { id, firstName: null, lastName: null, displayName: `User ${id}` };
}

function textMessage(
  id: string,
  createdDate: string,
  userId: string,
  content = "hello",
): TextChatMessageNode {
  return {
    __typename: "TextChatMessage",
    id,
    createdDate,
    user: user(userId),
    updatedDate: null,
    deletedDate: null,
    replyTo: null,
    content,
  };
}

function memberJoined(
  id: string,
  createdDate: string,
  userId: string,
): MemberJoinedChatMessageNode {
  return {
    __typename: "MemberJoinedChatMessage",
    id,
    createdDate,
    member: user(userId),
  };
}

function edge(node: ChatMessageNode): Edge<ChatMessageNode> {
  return { cursor: node.id, node };
}

describe("localDayKey", () => {
  it("buckets two timestamps on the same local day into the same key", () => {
    expect(localDayKey("2025-06-15T14:00:00Z")).toBe(
      localDayKey("2025-06-15T20:00:00Z"),
    );
  });

  it("buckets timestamps across local midnight into different keys", () => {
    const before = localDayKey("2025-06-11T03:59:00Z");
    const after = localDayKey("2025-06-11T04:01:00Z");
    expect(before).not.toBe(after);
  });

  it("buckets by local day even when the UTC day differs (cross-tz fixture)", () => {
    expect(localDayKey("2025-03-03T04:30:00Z")).toBe(localDayKey("2025-03-02T12:00:00Z"));
    expect(localDayKey("2025-03-03T04:30:00Z")).not.toBe(localDayKey("2025-03-03T12:00:00Z"));
  });
});

describe("classifyDayLabel", () => {
  const now = new Date("2025-06-15T16:00:00Z");

  it("classifies a timestamp on the same local day as today", () => {
    expect(classifyDayLabel("2025-06-15T20:00:00Z", now)).toEqual({
      kind: "today",
    });
  });

  it("classifies a timestamp on the previous local day as yesterday", () => {
    expect(classifyDayLabel("2025-06-14T20:00:00Z", now)).toEqual({
      kind: "yesterday",
    });
  });

  it("classifies an older date in the current year without the year", () => {
    expect(classifyDayLabel("2025-03-03T04:30:00Z", now)).toEqual({
      kind: "date",
      withYear: false,
    });
  });

  it("classifies a date in a previous year with the year", () => {
    expect(classifyDayLabel("2024-06-15T20:00:00Z", now)).toEqual({
      kind: "date",
      withYear: true,
    });
  });

  it("resolves local-midnight boundaries using local days, not UTC days", () => {
    const nowNearLocalMidnight = new Date("2025-06-15T03:00:00Z");

    expect(
      classifyDayLabel("2025-06-14T05:00:00Z", nowNearLocalMidnight),
    ).toEqual({ kind: "today" });

    expect(
      classifyDayLabel("2025-06-13T22:00:00Z", nowNearLocalMidnight),
    ).toEqual({ kind: "yesterday" });
  });
});

describe("buildThreadItems", () => {
  it("flags only the first message of a single day as isDayStart", () => {
    const messages = [
      textMessage("m1", "2025-06-15T14:00:00Z", "1"),
      textMessage("m2", "2025-06-15T14:01:00Z", "1"),
      textMessage("m3", "2025-06-15T14:02:00Z", "2"),
    ];

    const items = buildThreadItems(messages);

    expect(items).toHaveLength(messages.length);
    expect(items.map((i) => i.isDayStart)).toEqual([true, false, false]);
    expect(items.map((i) => i.isGroupStart)).toEqual([true, false, true]);
  });

  it("marks the first item of a second day as both isDayStart and isGroupStart", () => {
    const messages = [
      textMessage("m1", "2025-06-15T14:00:00Z", "1"),
      textMessage("m2", "2025-06-15T14:01:00Z", "1"),
      textMessage("m3", "2025-06-16T14:00:00Z", "1"),
    ];

    const items = buildThreadItems(messages);

    expect(items[2].isDayStart).toBe(true);
    expect(items[2].isGroupStart).toBe(true);
  });

  it("breaks a same-sender run at midnight even within the 5-minute grouping window", () => {
    const messages = [
      textMessage("m1", "2025-06-11T03:59:00Z", "1"),
      textMessage("m2", "2025-06-11T04:01:00Z", "1"),
    ];

    const items = buildThreadItems(messages);

    expect(items[0].dayKey).not.toBe(items[1].dayKey);
    expect(items[1].isDayStart).toBe(true);
    expect(items[1].isGroupStart).toBe(true);
  });

  it("buckets a message by local day even when its UTC day differs", () => {
    const messages = [
      textMessage("m1", "2025-03-02T12:00:00Z", "1"),
      textMessage("m2", "2025-03-03T04:30:00Z", "1"),
    ];

    const items = buildThreadItems(messages);

    expect(items[0].dayKey).toBe(items[1].dayKey);
    expect(items[1].isDayStart).toBe(false);
  });

  it("lets a system notice break the run without giving it its own separator", () => {
    const messages: ChatMessageNode[] = [
      textMessage("m1", "2025-06-15T14:00:00Z", "1"),
      memberJoined("m2", "2025-06-15T14:01:00Z", "2"),
      textMessage("m3", "2025-06-15T14:02:00Z", "1"),
    ];

    const items = buildThreadItems(messages);

    expect(items.map((i) => i.isDayStart)).toEqual([true, false, false]);
    expect(items.map((i) => i.isGroupStart)).toEqual([true, true, true]);
  });

  it("recomputes isDayStart correctly across the full array when older history is prepended", () => {
    const day2Only = [
      textMessage("m3", "2025-06-16T14:00:00Z", "1"),
      textMessage("m4", "2025-06-16T14:01:00Z", "1"),
    ];
    const itemsBefore = buildThreadItems(day2Only);
    expect(itemsBefore[0].isDayStart).toBe(true);

    const withOlderDayPrepended = [
      textMessage("m1", "2025-06-15T14:00:00Z", "1"),
      textMessage("m2", "2025-06-15T14:01:00Z", "1"),
      ...day2Only,
    ];
    const itemsAfter = buildThreadItems(withOlderDayPrepended);

    expect(itemsAfter[0].isDayStart).toBe(true);
    expect(itemsAfter[2].isDayStart).toBe(true);
  });
});

describe("reconcileMessages", () => {
  it("upserts a changed node (edit/delete) in place", () => {
    const prev = [
      edge(textMessage("m1", "2025-06-15T14:00:00Z", "1", "original")),
      edge(textMessage("m2", "2025-06-15T14:01:00Z", "1", "second")),
    ];
    const editedM1 = textMessage("m1", "2025-06-15T14:00:00Z", "1", "edited");
    const incoming = [edge(editedM1)];

    const result = reconcileMessages(prev, incoming);

    expect(result).toHaveLength(2);
    const m1 = result.find((e) => e.node.id === "m1");
    expect((m1?.node as TextChatMessageNode).content).toBe("edited");
  });

  it("inserts a new tail message in sorted position", () => {
    const prev = [
      edge(textMessage("m1", "2025-06-15T14:00:00Z", "1")),
      edge(textMessage("m2", "2025-06-15T14:01:00Z", "1")),
    ];
    const incoming = [
      edge(textMessage("m2", "2025-06-15T14:01:00Z", "1")),
      edge(textMessage("m3", "2025-06-15T14:02:00Z", "1")),
    ];

    const result = reconcileMessages(prev, incoming);

    expect(result.map((e) => e.node.id)).toEqual(["m1", "m2", "m3"]);
  });

  it("retains older loaded history not present in the incoming window", () => {
    const prev = [
      edge(textMessage("m0", "2025-06-14T14:00:00Z", "1")),
      edge(textMessage("m1", "2025-06-15T14:00:00Z", "1")),
    ];
    const incoming = [edge(textMessage("m1", "2025-06-15T14:00:00Z", "1"))];

    const result = reconcileMessages(prev, incoming);

    expect(result.map((e) => e.node.id)).toEqual(["m0", "m1"]);
  });

  it("dedups by id when the same message appears in both prev and incoming", () => {
    const m1 = textMessage("m1", "2025-06-15T14:00:00Z", "1");
    const result = reconcileMessages([edge(m1)], [edge(m1)]);

    expect(result).toHaveLength(1);
  });
});

describe("hasReconnectGap", () => {
  it("is false when there is no prior or no incoming history", () => {
    const someEdge = edge(textMessage("m1", "2025-06-15T14:00:00Z", "1"));
    expect(hasReconnectGap([], [someEdge])).toBe(false);
    expect(hasReconnectGap([someEdge], [])).toBe(false);
  });

  it("is false when the incoming window overlaps the retained tail", () => {
    const prev = [edge(textMessage("m1", "2025-06-15T14:00:00Z", "1"))];
    const incoming = [
      edge(textMessage("m1", "2025-06-15T14:00:00Z", "1")),
      edge(textMessage("m2", "2025-06-15T14:05:00Z", "1")),
    ];

    expect(hasReconnectGap(prev, incoming)).toBe(false);
  });

  it("is true when the incoming window's oldest message is strictly newer than the retained tail's newest", () => {
    const prev = [edge(textMessage("m1", "2025-06-15T14:00:00Z", "1"))];
    const incoming = [edge(textMessage("m2", "2025-06-15T15:00:00Z", "1"))];

    expect(hasReconnectGap(prev, incoming)).toBe(true);
  });
});

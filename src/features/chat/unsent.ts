import { isUserChatMessage, type UserChatMessage } from "@/features/chat/chat-guards";
import { useSyncExternalStore } from "react";
import type { ChatMessageFragment } from "./message-list.generated";
import { newerMessage } from "./message-thread";

export interface MessageEdit {
  messageId: string;
  content: string;
}

export interface Unsent {
  text: string;
  file: File | null;
  replyTo: UserChatMessage | null;
  requestId: string | null;
  isSending: boolean;
  edit: MessageEdit | null;
}

const NOTHING: Unsent = {
  text: "",
  file: null,
  replyTo: null,
  requestId: null,
  isSending: false,
  edit: null,
};

function isSameMessage(a: Unsent, b: Unsent) {
  return (
    a.text.trim() === b.text.trim() && a.file === b.file && a.replyTo?.id === b.replyTo?.id
  );
}

export function createUnsentByRoom() {
  const byRoom = new Map<string, Unsent>();
  const listeners = new Set<() => void>();
  const tellAll = () => listeners.forEach((listener) => listener());
  const of = (roomId: string) => byRoom.get(roomId) ?? NOTHING;
  const change = (roomId: string, changed: Partial<Unsent>) => {
    const before = of(roomId);
    const after = { ...before, ...changed };
    byRoom.set(roomId, isSameMessage(before, after) ? after : { ...after, requestId: null });
    tellAll();
  };

  return {
    of,
    change,
    updateReply(roomId: string, message: ChatMessageFragment) {
      const { replyTo } = of(roomId);
      if (replyTo?.id === message.id && isUserChatMessage(message)) {
        change(roomId, { replyTo: newerMessage<UserChatMessage>(replyTo, message) });
      }
    },
    forget(roomId: string) {
      byRoom.delete(roomId);
      tellAll();
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export type UnsentByRoom = ReturnType<typeof createUnsentByRoom>;

export function useUnsent<T>(unsent: UnsentByRoom, roomId: string, pick: (held: Unsent) => T): T {
  const read = () => pick(unsent.of(roomId));
  return useSyncExternalStore(unsent.subscribe, read, read);
}

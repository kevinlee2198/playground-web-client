import type { UserChatMessage } from "@/lib/types/chat-guards";
import { useSyncExternalStore } from "react";

export interface MessageEdit {
  messageId: string;
  content: string;
}

export interface Unsent {
  text: string;
  file: File | null;
  replyTo: UserChatMessage | null;
  isSending: boolean;
  edit: MessageEdit | null;
}

const NOTHING: Unsent = {
  text: "",
  file: null,
  replyTo: null,
  isSending: false,
  edit: null,
};

export function createUnsentByRoom() {
  const byRoom = new Map<string, Unsent>();
  const listeners = new Set<() => void>();
  const tellAll = () => listeners.forEach((listener) => listener());
  const of = (roomId: string) => byRoom.get(roomId) ?? NOTHING;

  return {
    of,
    change(roomId: string, changed: Partial<Unsent>) {
      byRoom.set(roomId, { ...of(roomId), ...changed });
      tellAll();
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

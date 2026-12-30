import { shouldShowSender } from "./chat-utils";
import type { ChatMessageFragment } from "./message-list.generated";

export type DayKey = string;

export interface MessageThreadItem {
  message: ChatMessageFragment;
  isGroupStart: boolean;
  isDayStart: boolean;
  dayKey: DayKey;
  dayTimestamp: string;
}

function dayKeyFromDate(d: Date): DayKey {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function localDayKey(iso: string): DayKey {
  return dayKeyFromDate(new Date(iso));
}

export function buildThreadItems(
  messages: ChatMessageFragment[],
): MessageThreadItem[] {
  const items: MessageThreadItem[] = [];
  let prevDayKey: DayKey | null = null;
  for (let i = 0; i < messages.length; i++) {
    const message = messages[i];
    const dayKey = localDayKey(message.createdDate);
    const isDayStart = dayKey !== prevDayKey;
    const isGroupStart = isDayStart || shouldShowSender(messages, i);
    items.push({
      message,
      isGroupStart,
      isDayStart,
      dayKey,
      dayTimestamp: message.createdDate,
    });
    prevDayKey = dayKey;
  }
  return items;
}

export type DayLabelKind =
  | { kind: "today" }
  | { kind: "yesterday" }
  | { kind: "date"; withYear: boolean };

export function classifyDayLabel(timestamp: string, now: Date): DayLabelKind {
  const date = new Date(timestamp);
  const dayKey = dayKeyFromDate(date);

  if (dayKey === dayKeyFromDate(now)) return { kind: "today" };

  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  if (dayKey === dayKeyFromDate(yesterday)) return { kind: "yesterday" };

  return { kind: "date", withYear: date.getFullYear() !== now.getFullYear() };
}

import type { ChatMessagesPage } from "@/app/api/read/chat-messages/read-chat-messages";
import { createAnswerOrder } from "@/components/chat/answer-order";
import type { ChatMessageFragment } from "@/components/chat/message-list.generated";
import {
  changeShown,
  EMPTY_THREAD,
  mergeChange,
  mergeMessages,
  mergeNewestPage,
  mergeOlderPage,
  type MessageThread,
  restartFromPage,
} from "@/components/chat/message-thread";
import { type Dispatch, type SetStateAction, useState } from "react";

const dateOf = ({ createdDate }: ChatMessageFragment) => Date.parse(createdDate);

function createThreadWriters(setThread: Dispatch<SetStateAction<MessageThread>>) {
  const order = createAnswerOrder<ChatMessagesPage>();
  let newestRead = 0;
  let isReadDue = false;
  let completeUpTo = -Infinity;
  let olderRead: AbortController | null = null;

  return {
    addArrived(message: ChatMessageFragment) {
      if (!isReadDue) completeUpTo = Math.max(completeUpTo, dateOf(message));
      setThread((prev) => mergeMessages(prev, [{ node: message }]));
    },
    addSent(message: ChatMessageFragment) {
      setThread((prev) => mergeMessages(prev, [{ node: message }]));
    },
    applyLiveChange(message: ChatMessageFragment) {
      setThread((prev) => mergeChange(prev, message));
    },
    changeMessage(messageId: string, change: (message: ChatMessageFragment) => ChatMessageFragment) {
      setThread((prev) => changeShown(prev, messageId, change));
    },
    emptyThread() {
      olderRead?.abort();
      setThread(EMPTY_THREAD);
    },
    startNewestRead() {
      const thisRead = ++newestRead;
      isReadDue = true;
      const { settle, end } = order.start();
      return {
        end,
        show(answer: ChatMessagesPage, shown: MessageThread): MessageThread | undefined {
          const page = settle(answer);
          if (!page) return undefined;
          if (thisRead === newestRead) isReadDue = false;
          const oldest = page.edges.at(0)?.node;
          const newest = page.edges.at(-1)?.node;
          const gap = oldest !== undefined && dateOf(oldest) > completeUpTo;
          if (newest) completeUpTo = Math.max(completeUpTo, dateOf(newest));
          if (gap) olderRead?.abort();
          const mergePage = gap ? restartFromPage : mergeNewestPage;
          setThread((prev) => mergePage(prev, page));
          return mergePage(shown, page);
        },
      };
    },
    startOlderRead() {
      const reading = new AbortController();
      const { signal } = reading;
      olderRead = reading;
      return {
        signal,
        show(page: ChatMessagesPage) {
          if (!signal.aborted) setThread((prev) => mergeOlderPage(prev, page));
        },
      };
    },
  };
}

export function useConversationThread() {
  const [thread, setThread] = useState(EMPTY_THREAD);
  const [writers] = useState(() => createThreadWriters(setThread));
  return { thread, ...writers };
}

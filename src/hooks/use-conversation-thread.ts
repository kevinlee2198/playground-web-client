import type { ChatMessagesPage } from "@/app/api/read/chat-messages/read-chat-messages";
import { createAnswerOrder } from "@/components/chat/answer-order";
import { hasReconnectGap } from "@/components/chat/chat-thread-utils";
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

function createThreadWriters(setThread: Dispatch<SetStateAction<MessageThread>>) {
  const order = createAnswerOrder<ChatMessagesPage>();
  let newestRead = 0;
  let arrivedSinceRead: Set<string> | null = null;
  let olderRead: AbortController | null = null;

  return {
    addArrived(message: ChatMessageFragment) {
      arrivedSinceRead?.add(message.id);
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
      arrivedSinceRead ??= new Set();
      const { settle, end } = order.start();
      return {
        end,
        show(answer: ChatMessagesPage, shown: MessageThread): MessageThread | undefined {
          const page = settle(answer);
          if (!page) return undefined;
          const arrived = arrivedSinceRead;
          if (thisRead === newestRead) arrivedSinceRead = null;
          const gap = hasReconnectGap(
            shown.edges.filter(({ node }) => !arrived?.has(node.id)),
            page.edges,
          );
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

"use client";

import { LoadError } from "@/components/playground/load-error";
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
  useMessageScroller,
  useMessageScrollerScrollable,
} from "@/components/ui/message-scroller";
import { TypographyMuted } from "@/components/ui/typography";
import { toast } from "@/components/ui/toast";
import { usePrefersReducedMotion } from "@/hooks/use-prefers-reduced-motion";
import { isUserChatMessage, type UserChatMessage } from "@/features/chat/chat-guards";
import { cn } from "@/lib/utils";
import { useTranslations } from "next-intl";
import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
} from "react";
import { buildThreadItems } from "./chat-thread-utils";
import { DaySeparator } from "./day-separator";
import { MessageBubble } from "./message-bubble";
import type { ChatMessageFragment } from "./message-list.generated";
import { SystemMessageBubble } from "./system-message-bubble";
import type { MessageEdit } from "./unsent";

export interface MessageListHandle {
  scrollToNewest: () => void;
}

interface MessageListProps {
  ref?: React.Ref<MessageListHandle>;
  headingId: string;
  messages: { node: ChatMessageFragment }[];
  currentUserId: string;
  canSendMessage: boolean;
  canModerateMessages: boolean;
  deletedMessageIds: ReadonlySet<string>;
  onReply: (message: UserChatMessage) => void;
  onReport: (message: UserChatMessage) => void;
  onDelete: (messageId: string) => void;
  onLoadOlder: () => void;
  hasOlderMessages: boolean;
  isLoadingOlder: boolean;
  olderFailure: "signIn" | "failed" | null;
  editingMessageId: string | null;
  isSavingEdit: boolean;
  keptEdit: MessageEdit | null;
  onEditChange: (messageId: string, content: string) => void;
  onSaveEdit: (messageId: string, content: string) => void;
  onCancelEdit: () => void;
}

function flashHighlight(messageId: string) {
  const el = document.getElementById(`message-${messageId}`);
  if (!el) return;
  el.classList.add("transition-colors", "duration-700");
  el.classList.add("bg-accent/20");
  window.setTimeout(() => el.classList.remove("bg-accent/20"), 1000);
}

export function MessageList(props: MessageListProps) {
  const { isLoadingOlder } = props;
  const t = useTranslations("chat");
  const prefersReducedMotion = usePrefersReducedMotion();
  const viewportRef = useRef<HTMLDivElement>(null);

  return (
    <MessageScrollerProvider
      autoScroll
      defaultScrollPosition="end"
      scrollEdgeThreshold={100}
    >
      <MessageScroller className="flex-1">
        <MessageScrollerViewport
          ref={viewportRef}
          aria-label={t("thread.ariaLabel")}
          className="scrollbar-thumb-border scrollbar-track-transparent"
        >
          <div className="sticky top-0 z-10 h-0">
            <OlderMessagesLayer {...props} />
          </div>
          <MessageScrollerContent
            className="gap-1 py-4 short-window:py-1"
            aria-busy={isLoadingOlder || undefined}
          >
            <MessageListInner {...props} viewportRef={viewportRef} />
          </MessageScrollerContent>
        </MessageScrollerViewport>

        <MessageScrollerButton
          direction="end"
          behavior={prefersReducedMotion ? "auto" : "smooth"}
          aria-label={t("thread.jumpToLatest")}
        />
      </MessageScroller>
    </MessageScrollerProvider>
  );
}

function OlderMessagesLayer({
  headingId,
  onLoadOlder,
  isLoadingOlder,
  olderFailure,
}: Pick<MessageListProps, "headingId" | "onLoadOlder" | "isLoadingOlder" | "olderFailure">) {
  const tCommon = useTranslations("common");
  const { start: isBelowTop } = useMessageScrollerScrollable();

  if (olderFailure && !isBelowTop) {
    return (
      <LoadError
        headingId={headingId}
        onRetry={onLoadOlder}
        isLoading={isLoadingOlder}
        failure={olderFailure}
        className="bg-background py-3"
      />
    );
  }

  return (
    <div className="pointer-events-none flex justify-center pt-2" aria-hidden="true">
      {isLoadingOlder && (
        <TypographyMuted className="rounded-full bg-background/90 px-3 py-1 shadow-sm">
          {tCommon("pending.loading")}
        </TypographyMuted>
      )}
    </div>
  );
}

interface MessageListInnerProps extends MessageListProps {
  viewportRef: React.RefObject<HTMLDivElement | null>;
}

function MessageListInner({
  messages,
  currentUserId,
  canSendMessage,
  canModerateMessages,
  deletedMessageIds,
  onReply,
  onReport,
  onDelete,
  onLoadOlder,
  hasOlderMessages,
  isLoadingOlder,
  editingMessageId,
  isSavingEdit,
  keptEdit,
  onEditChange,
  onSaveEdit,
  onCancelEdit,
  viewportRef,
  ref,
}: MessageListInnerProps) {
  const t = useTranslations("chat");
  const prefersReducedMotion = usePrefersReducedMotion();
  const { scrollToEnd, scrollToMessage } = useMessageScroller();
  const { start } = useMessageScrollerScrollable();

  useImperativeHandle(ref, () => ({ scrollToNewest: scrollToEnd }), [
    scrollToEnd,
  ]);

  const messageNodes = useMemo(() => messages.map((e) => e.node), [messages]);
  const threadItems = useMemo(
    () => buildThreadItems(messageNodes),
    [messageNodes],
  );

  // Edge-triggered load-older: fire only on the true→false transition of
  // `start` (the top edge becoming unreachable), never level-triggered —
  // `useMessageScrollerScrollable` starts as a placeholder before
  // measurement and updates on a deferred rAF, so a level-triggered check
  // would eagerly fetch on every mount and double-fire in the stale window.
  const prevStart = useRef(start);

  useEffect(() => {
    const was = prevStart.current;
    prevStart.current = start;
    if (was && !start && hasOlderMessages && !isLoadingOlder) {
      onLoadOlder();
    }
  }, [start, hasOlderMessages, isLoadingOlder, onLoadOlder]);

  const lastFallbackCount = useRef(-1);
  useEffect(() => {
    if (!hasOlderMessages || isLoadingOlder) return;
    if (lastFallbackCount.current === threadItems.length) return;
    const raf = requestAnimationFrame(() => {
      const vp = viewportRef.current;
      if (vp && vp.scrollHeight <= vp.clientHeight) {
        lastFallbackCount.current = threadItems.length;
        onLoadOlder();
      }
    });
    return () => cancelAnimationFrame(raf);
  }, [hasOlderMessages, isLoadingOlder, threadItems.length, viewportRef, onLoadOlder]);

  const onScrollToReply = useCallback(
    (messageId: string) => {
      const ok = scrollToMessage(messageId, {
        align: "center",
        behavior: prefersReducedMotion ? "auto" : "smooth",
      });
      if (!ok) {
        toast.add({ title: t("notices.originalNotAvailable"), type: "info" });
        return;
      }
      flashHighlight(messageId);
    },
    [scrollToMessage, prefersReducedMotion, t],
  );

  return (
    <>
      {threadItems.map((item) => {
        const dayMarker = item.isDayStart && (
          <DaySeparator timestamp={item.dayTimestamp} />
        );

        if (!isUserChatMessage(item.message)) {
          return (
            <MessageScrollerItem
              key={item.message.id}
              messageId={item.message.id}
              className={cn(item.isGroupStart && "mt-3")}
            >
              {dayMarker}
              <SystemMessageBubble message={item.message} />
            </MessageScrollerItem>
          );
        }

        const message = item.message;
        return (
          <MessageScrollerItem
            key={message.id}
            messageId={message.id}
            className={cn(item.isGroupStart && "mt-3")}
          >
            {dayMarker}
            <MessageBubble
              message={message}
              isOwn={message.user.id === currentUserId}
              isGroupStart={item.isGroupStart}
              canSendMessage={canSendMessage}
              canModerateMessages={canModerateMessages}
              isEditing={editingMessageId === message.id}
              isSavingEdit={isSavingEdit}
              keptEdit={keptEdit?.messageId === message.id ? keptEdit.content : undefined}
              deletedMessageIds={deletedMessageIds}
              onReply={() => onReply(message)}
              onEditChange={(content) => onEditChange(message.id, content)}
              onSaveEdit={(content) => onSaveEdit(message.id, content)}
              onCancelEdit={onCancelEdit}
              onReport={() => onReport(message)}
              onDelete={() => onDelete(message.id)}
              onScrollToReply={onScrollToReply}
            />
          </MessageScrollerItem>
        );
      })}
    </>
  );
}

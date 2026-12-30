"use client";

import { requestChatMediaUpload } from "@/lib/upload/actions";
import {
  type ChatMessagesPage,
  readChatMessages,
} from "@/features/chat/reads/read-chat-messages";
import { type ChatRoom, readChatRoom } from "@/features/chat/reads/read-chat-room";
import { usePageSubject } from "@/components/auth/page-person";
import { LoadError } from "@/components/playground/load-error";
import { announceWhile } from "@/components/playground/status-line";
import { LoadingStatus } from "@/components/ui/loading-status";
import { toast } from "@/components/ui/toast";
import { TypographyMuted } from "@/components/ui/typography";
import { outcomeOf, useChange } from "@/hooks/use-change";
import type { ChatRoomEvent } from "@/features/chat/use-chat-events";
import type { ListRead } from "@/features/chat/use-chat-rooms";
import { ReportDialog } from "@/features/report/report-dialog";
import { useConversationRoom } from "@/features/chat/use-conversation-room";
import { useConversationThread } from "@/features/chat/use-conversation-thread";
import { useFocusAfterClosing } from "@/hooks/use-focus-after-closing";
import { useIsPageVisible } from "@/hooks/use-is-page-visible";
import { useMarkRead } from "@/hooks/use-mark-read";
import type { ChangeError, Outcome } from "@/lib/graphql/change";
import type { ReadResult } from "@/lib/graphql/read-for";
import { failureOf } from "@/lib/read-from";
import { isUserChatMessage, type UserChatMessage } from "@/features/chat/chat-guards";
import { uploadFailureMessage, uploadFile } from "@/lib/upload/upload-file";
import { useTranslations } from "next-intl";
import {
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
} from "react";
import { deleteMessage, editMessage, markChatRoomRead, sendMessage } from "./actions";
import { addMembers, hasAnswers, removeMemberOf } from "./chat-members";
import { ConversationHeader } from "./conversation-header";
import { DeleteMessageDialog } from "./delete-message-dialog";
import { DmDisabledBanner } from "./dm-disabled-banner";
import { MemberListPanel } from "./member-list-panel";
import { MessageInput, type OutgoingMessage } from "./message-input";
import { MessageList, type MessageListHandle } from "./message-list";
import type { ChatMessageFragment } from "./message-list.generated";
import { laterMessage } from "./message-thread";
import { NotUpToDate } from "./not-up-to-date";
import { type MessageEdit, type UnsentByRoom, useUnsent } from "./unsent";

interface ConversationViewProps {
  id: string;
  roomId: string;
  currentUserId: string;
  unsent: UnsentByRoom;
  onBack: () => void;
  onLeft: () => void;
  onGone: () => void;
  onReadAgain: () => void;
  subscribeToEvents: (listener: (event: ChatRoomEvent) => void) => () => void;
  reading: number;
  listRead: ListRead;
}

interface FinishedReading {
  reading: number;
  failure: "signIn" | "failed" | null;
}

function didUserMessageChange(prev: ChatMessageFragment, next: ChatMessageFragment): boolean {
  if (!isUserChatMessage(prev) || !isUserChatMessage(next)) return true;
  return (
    prev.updatedDate !== next.updatedDate ||
    prev.deletedDate !== next.deletedDate
  );
}

function hasTheWordsOf(message: ChatMessageFragment | undefined, edit: MessageEdit | null) {
  return (
    message?.__typename === "TextChatMessage" &&
    !message.deletedDate &&
    message.content === edit?.content.trim()
  );
}

export function ConversationView({
  id,
  roomId,
  currentUserId,
  unsent,
  onBack,
  onLeft,
  onGone,
  onReadAgain,
  subscribeToEvents,
  reading,
  listRead,
}: ConversationViewProps) {
  const t = useTranslations("chat");
  const tRoot = useTranslations();
  const owner = usePageSubject();

  const { room, changeMembers, readMoreMembers, startRoomRead, reopen } = useConversationRoom();
  const {
    thread,
    addArrived,
    addSent,
    applyLiveChange,
    changeMessage,
    emptyThread,
    startNewestRead,
    startOlderRead,
  } = useConversationThread();
  const { edges: messages, pageInfo: messagesPageInfo } = thread;
  const editingMessageId = useUnsent(unsent, roomId, ({ edit }) => edit?.messageId ?? null);
  const messageFieldRef = useFocusAfterClosing<HTMLTextAreaElement>(editingMessageId !== null, id);
  const [keptEdit] = useState(() => unsent.of(roomId).edit);
  const [lastFinished, setLastFinished] = useState<FinishedReading | null>(null);
  const isReading = lastFinished?.reading !== reading;
  const failure = lastFinished?.failure ?? null;
  const [isLoadingOlder, setIsLoadingOlder] = useState(false);
  const [olderFailure, setOlderFailure] = useState<"signIn" | "failed" | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [messageToDelete, setMessageToDelete] = useState<string | null>(null);
  const [reportDialogOpen, setReportDialogOpen] = useState(false);
  const [messageToReport, setMessageToReport] = useState<UserChatMessage | null>(null);
  const [isSavingEdit, sendEdit] = useChange();
  const [isDeleting, sendDelete] = useChange();
  const membersChange = useChange();
  const [isChangingMembers] = membersChange;
  const [membersOpen, setMembersOpen] = useState(false);

  const [newestToMark, setNewestToMark] = useState<ChatMessageFragment | null>(null);
  const markRead = useMarkRead((messageId) =>
    markChatRoomRead(owner, { chatRoomId: roomId, messageId }),
  );
  const isGone = room === null;
  const isLoaded = Boolean(room && messagesPageInfo);
  const canMark = useIsPageVisible() && isLoaded && !isReading && !failure;
  const couldNotLoad = !isLoaded && !isGone && failure !== null;
  const shownFailure = failure ?? listRead.failure;

  const messageListRef = useRef<MessageListHandle>(null);
  const leavingRef = useRef<AbortController>(null);
  const latestReadingRef = useRef<Promise<void>>(null);
  const eventCountRef = useRef(0);

  const deletedMessageIds = useMemo(
    () =>
      new Set(
        messages
          .filter((e) => isUserChatMessage(e.node) && e.node.deletedDate)
          .map((e) => e.node.id),
      ),
    [messages],
  );

  const closeEdit = () => unsent.change(roomId, { edit: null });

  const endEdit = (changed: ChatMessageFragment | undefined) => {
    const isSaved = hasTheWordsOf(changed, unsent.of(roomId).edit);
    closeEdit();
    if (!isSaved) toast.add({ title: t("notices.editingInterrupted"), type: "info" });
  };

  const markUpTo = (message: ChatMessageFragment | undefined) => {
    if (message) setNewestToMark((held) => laterMessage(held, message));
  };

  const markShown = useEffectEvent((messageId: string) => void markRead(messageId));
  useEffect(() => {
    if (canMark && newestToMark) markShown(newestToMark.id);
  }, [canMark, newestToMark]);

  const lacksAnswers = room?.members.edges.some(({ node }) => !hasAnswers(node));
  const mustReadAnswers =
    membersOpen &&
    room?.canAddMember &&
    lacksAnswers &&
    !isChangingMembers &&
    !isReading &&
    !failure;

  const readAnswers = useEffectEvent(onReadAgain);
  useEffect(() => {
    if (mustReadAnswers) readAnswers();
  }, [mustReadAnswers]);

  const showRoom = (read: ReturnType<typeof startRoomRead>, result: ReadResult<ChatRoom>) => {
    if (read.show(result) !== null) return;
    emptyThread();
    onGone();
  };

  const showMessages = (read: ReturnType<typeof startNewestRead>, page: ChatMessagesPage) => {
    const next = read.show(page, thread);
    if (!next) return;
    markUpTo(page.edges.at(-1)?.node);
    for (const { node } of next.edges) unsent.updateReply(roomId, node);

    const shown = messages.find(({ node }) => node.id === editingMessageId)?.node;
    const kept = next.edges.find(({ node }) => node.id === editingMessageId)?.node;
    if (shown && (!kept || didUserMessageChange(shown, kept))) endEdit(kept);
  };

  const readAgainIfOutdated = useEffectEvent((finished: number, eventsBefore: number) => {
    if (finished !== reading) return true;
    if (eventCountRef.current === eventsBefore) return false;
    onReadAgain();
    return true;
  });

  const showAnswers = useEffectEvent(
    (
      roomRead: ReturnType<typeof startRoomRead>,
      roomResult: ReadResult<ChatRoom>,
      messagesRead: ReturnType<typeof startNewestRead>,
      messagesResult: ReadResult<ChatMessagesPage>,
    ) => {
      showRoom(roomRead, roomResult);
      if (roomResult.kind === "notFound") return null;
      if (messagesResult.kind === "loaded") showMessages(messagesRead, messagesResult.data);
      return failureOf(roomResult, messagesResult);
    },
  );

  useEffect(() => {
    const leaving = new AbortController();
    leavingRef.current = leaving;
    return () => leaving.abort();
  }, []);

  useEffect(() => {
    const { signal } = leavingRef.current!;
    const earlierReading = latestReadingRef.current;
    const eventsBefore = eventCountRef.current;
    const roomRead = startRoomRead();
    const messagesRead = startNewestRead();

    const readConversation = async () => {
      const [roomResult, messagesResult] = await Promise.all([
        readChatRoom({ id: roomId }, signal),
        readChatMessages({ chatRoomId: roomId }, signal),
      ]);
      roomRead.end();
      messagesRead.end();
      if (signal.aborted) return;
      if (roomResult.kind === "notFound" && readAgainIfOutdated(reading, eventsBefore)) return;

      const failure = showAnswers(roomRead, roomResult, messagesRead, messagesResult);
      if (failure) await earlierReading;
      setLastFinished((last) => (last && last.reading > reading ? last : { reading, failure }));
    };

    latestReadingRef.current = readConversation();
  }, [reading, roomId, startRoomRead, startNewestRead]);

  const handleIncomingEvent = useEffectEvent((event: ChatRoomEvent) => {
    if (event.chatRoomId !== roomId) return;
    eventCountRef.current += 1;
    if (isGone && !isReading) {
      reopen();
      onReadAgain();
    }

    if ("chatMessage" in event) {
      const message = event.chatMessage;
      if (!message) return;
      if (event.__typename === "ChatMessageSentEvent") {
        addArrived(message);
        markUpTo(message);
        return;
      }
      applyLiveChange(message);
      if (message.id === editingMessageId) endEdit(message);
      return;
    }

    switch (event.__typename) {
      case "ChatRoomMemberAddedEvent":
        changeMembers(addMembers([event.member]));
        break;
      case "ChatRoomMemberRemovedEvent":
        changeMembers(removeMemberOf(event.userId));
        break;
    }
  });

  useEffect(
    () => subscribeToEvents(handleIncomingEvent),
    [subscribeToEvents],
  );

  function sendTextOrFile({
    requestId,
    text,
    file,
    replyToId,
  }: OutgoingMessage): Promise<Outcome<{ chatMessage: ChatMessageFragment }, ChangeError>> {
    const message = { requestId, chatRoomId: roomId, replyToId };
    if (!file) return sendMessage(owner, { textMessage: { ...message, content: text } });

    return uploadFile(
      file,
      () => requestChatMediaUpload(owner, { mimeType: file.type, size: file.size }, roomId),
      (resourceId) =>
        sendMessage(owner, {
          mediaMessage: { ...message, resourceId, caption: text || undefined },
        }),
    );
  }

  const handleSend = async (message: OutgoingMessage) => {
    messageListRef.current?.scrollToNewest();
    const outcome = await announceWhile(outcomeOf(() => sendTextOrFile(message)));
    if (outcome.kind === "worked") {
      addSent(outcome.data.chatMessage);
      return true;
    }

    const sentence = uploadFailureMessage(outcome);
    if (sentence) toast.add({ title: tRoot(sentence), type: "error" });
    if (outcome.kind === "refused" && outcome.error.__typename === "RefusedError") onReadAgain();
    return false;
  };

  const handleEdit = (messageId: string, content: string) => {
    sendEdit((owner) => editMessage(owner, messageId, content), {
      worked: ({ chatMessage }) => {
        applyLiveChange(chatMessage);
        if (unsent.of(roomId).edit?.messageId === messageId) closeEdit();
      },
      readAgain: onReadAgain,
    });
  };

  const handleDelete = () => {
    if (!messageToDelete) return;

    sendDelete((owner) => deleteMessage(owner, messageToDelete), {
      worked: () => {
        const deletedDate = new Date().toISOString();
        changeMessage(messageToDelete, (message) =>
          isUserChatMessage(message) ? { ...message, deletedDate } : message,
        );
        setDeleteDialogOpen(false);
      },
      readAgain: () => {
        setDeleteDialogOpen(false);
        onReadAgain();
      },
    });
  };

  const focusAfterDeleting = () =>
    messageToDelete && deletedMessageIds.has(messageToDelete)
      ? document.getElementById(`message-${messageToDelete}`)
      : null;

  const handleLoadOlder = async () => {
    if (!messagesPageInfo?.hasPreviousPage || isLoadingOlder) return;

    const olderRead = startOlderRead();
    const { signal } = olderRead;
    setIsLoadingOlder(true);
    const result = await readChatMessages(
      { chatRoomId: roomId, before: messagesPageInfo.startCursor },
      signal,
    );
    setIsLoadingOlder(false);
    if (result.kind === "loaded") olderRead.show(result.data);
    setOlderFailure(signal.aborted ? null : failureOf(result));
  };

  const openDeleteDialog = (messageId: string) => {
    setMessageToDelete(messageId);
    setDeleteDialogOpen(true);
  };

  const openReportDialog = (message: UserChatMessage) => {
    setMessageToReport(message);
    setReportDialogOpen(true);
  };

  const showBlocked = ({ displayName }: UserChatMessage["user"]) => {
    setReportDialogOpen(false);
    toast.add({ title: tRoot("block.blocked", { name: displayName }), type: "success" });
    onReadAgain();
  };

  return (
    <div
      id={id}
      role="region"
      aria-label={t("conversation")}
      className="group/conversation flex flex-1 flex-col overflow-hidden outline-none"
    >
      <ConversationHeader
        room={room ?? null}
        currentUserId={currentUserId}
        onToggleMembers={() => setMembersOpen((open) => !open)}
        onBack={onBack}
      />

      {shownFailure && !couldNotLoad ? (
        <NotUpToDate
          headingId={id}
          onRetry={onReadAgain}
          isLoading={failure ? isReading : listRead.isReading}
          failure={shownFailure}
        />
      ) : null}

      {room && messagesPageInfo ? (
        <>
          <MessageList
            ref={messageListRef}
            headingId={id}
            messages={messages}
            currentUserId={currentUserId}
            canModerateMessages={room.canModerateMessages}
            deletedMessageIds={deletedMessageIds}
            canSendMessage={room.canSendMessage}
            onReply={(replyTo) => unsent.change(roomId, { replyTo })}
            onReport={openReportDialog}
            onDelete={openDeleteDialog}
            onLoadOlder={handleLoadOlder}
            hasOlderMessages={messagesPageInfo.hasPreviousPage}
            isLoadingOlder={isLoadingOlder}
            olderFailure={olderFailure}
            editingMessageId={editingMessageId}
            isSavingEdit={isSavingEdit}
            keptEdit={keptEdit}
            onEditChange={(messageId, content) =>
              unsent.change(roomId, { edit: { messageId, content } })
            }
            onSaveEdit={handleEdit}
            onCancelEdit={closeEdit}
          />

          <MessageInput
            roomId={roomId}
            unsent={unsent}
            onSend={handleSend}
            readOnly={!room.canSendMessage}
            fieldRef={messageFieldRef}
          />
          {room.canSendMessage ? null : (
            <DmDisabledBanner
              message={
                room.__typename === "DirectMessageChatRoom"
                  ? undefined
                  : t("sendDisabled")
              }
            />
          )}

          <DeleteMessageDialog
            open={deleteDialogOpen}
            onOpenChange={setDeleteDialogOpen}
            onConfirm={handleDelete}
            isDeleting={isDeleting}
            finalFocus={focusAfterDeleting}
          />

          {messageToReport ? (
            <ReportDialog
              open={reportDialogOpen}
              onOpenChange={setReportDialogOpen}
              reported={{ thing: "message", subject: { chatMessageId: messageToReport.id } }}
              isChatOfTwo={room.__typename === "DirectMessageChatRoom"}
              personToBlock={{
                ...messageToReport.user,
                onBlocked: () => showBlocked(messageToReport.user),
              }}
              onReadAgain={onReadAgain}
            />
          ) : null}
        </>
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center">
          <LoadingStatus
            loading={!isGone && !failure}
            label={tRoot("common.pending.loading")}
            size="lg"
          />
          <div role="status">
            {isGone ? <TypographyMuted>{t("errors.roomNotFound")}</TypographyMuted> : null}
          </div>
          {couldNotLoad ? (
            <LoadError
              headingId={id}
              onRetry={onReadAgain}
              isLoading={isReading}
              failure={failure}
            />
          ) : null}
        </div>
      )}

      {room ? (
        <MemberListPanel
          open={membersOpen}
          onOpenChange={setMembersOpen}
          roomId={roomId}
          members={room.members}
          readMoreMembers={(after) => readMoreMembers(roomId, after)}
          currentUserId={currentUserId}
          isDirectMessage={room.__typename === "DirectMessageChatRoom"}
          change={membersChange}
          onMembersChange={changeMembers}
          onLeft={onLeft}
          onReadAgain={onReadAgain}
          canAddMember={room.canAddMember}
          canLeave={room.canLeave}
        />
      ) : null}
    </div>
  );
}

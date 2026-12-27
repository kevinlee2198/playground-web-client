"use client";

import {
  deleteMessage,
  sendMediaMessage,
  sendMessage,
  updateMessage,
} from "@/app/[locale]/chat/actions";
import { requestChatMediaUpload } from "@/app/[locale]/upload/actions";
import {
  type ChatMessagesPage,
  readChatMessages,
} from "@/app/api/read/chat-messages/read-chat-messages";
import { type ChatRoom, readChatRoom } from "@/app/api/read/chat-room/read-chat-room";
import { usePageSubject } from "@/components/auth/page-person";
import { LoadError } from "@/components/playground/load-error";
import { LoadingStatus } from "@/components/ui/loading-status";
import { toast } from "@/components/ui/toast";
import { TypographyMuted } from "@/components/ui/typography";
import type { ChatRoomRole } from "@/graphql/enums.generated";
import { outcomeOf } from "@/hooks/use-change";
import type { ChatRoomEvent } from "@/hooks/use-chat-events";
import type { ListRead } from "@/hooks/use-chat-rooms";
import { useConversationRoom } from "@/hooks/use-conversation-room";
import { useConversationThread } from "@/hooks/use-conversation-thread";
import { useIsPageVisible } from "@/hooks/use-is-page-visible";
import { useMarkRead } from "@/hooks/use-mark-read";
import type { ReadResult } from "@/lib/graphql/read-for";
import { failureOf } from "@/lib/read-from";
import { uploadToS3 } from "@/lib/s3-upload";
import { isUserChatMessage } from "@/lib/types/chat-guards";
import { uploadFailureMessage } from "@/lib/upload-file";
import { useTranslations } from "next-intl";
import {
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
} from "react";
import { markChatRoomRead } from "./actions";
import { addMembers, type MembersChange, removeMemberOf } from "./chat-members";
import { ConversationHeader } from "./conversation-header";
import { DeleteMessageDialog } from "./delete-message-dialog";
import { DmDisabledBanner } from "./dm-disabled-banner";
import { MemberListPanel } from "./member-list-panel";
import { MessageInput } from "./message-input";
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

  const { room, changeMembers, readMoreMembers, closeSending, startRoomRead, reopen } =
    useConversationRoom();
  const {
    thread,
    addArrived,
    applyLiveChange,
    changeMessage,
    emptyThread,
    startNewestRead,
    startOlderRead,
  } = useConversationThread();
  const { edges: messages, pageInfo: messagesPageInfo } = thread;
  const editingMessageId = useUnsent(unsent, roomId, ({ edit }) => edit?.messageId ?? null);
  const [keptEdit] = useState(() => unsent.of(roomId).edit);
  const [lastFinished, setLastFinished] = useState<FinishedReading | null>(null);
  const isReading = lastFinished?.reading !== reading;
  const failure = lastFinished?.failure ?? null;
  const [isLoadingOlder, setIsLoadingOlder] = useState(false);
  const [olderFailure, setOlderFailure] = useState<"signIn" | "failed" | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [messageToDelete, setMessageToDelete] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [membersOpen, setMembersOpen] = useState(false);

  const [newestToMark, setNewestToMark] = useState<ChatMessageFragment | null>(null);
  const markRead = useMarkRead((messageId) =>
    markChatRoomRead(owner, { chatRoomId: roomId, messageId }),
  );
  const isGone = room === null;
  const isLoaded = Boolean(room && messagesPageInfo);
  const canMark = useIsPageVisible() && isLoaded && !isReading && !failure;
  const hasNeverLoaded = !isLoaded && !isGone && failure !== null;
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
      const isDropped =
        signal.aborted ||
        (roomResult.kind === "notFound" && readAgainIfOutdated(reading, eventsBefore));
      const failure = isDropped
        ? null
        : showAnswers(roomRead, roomResult, messagesRead, messagesResult);
      roomRead.end();
      messagesRead.end();
      if (isDropped) return;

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

  function handleSendError(
    result: { errorType?: string; message?: string },
    attempted: { text?: string },
  ) {
    if (result.errorType === "MutualFollowRequiredError") {
      closeSending();
      toast.add({
        title: attempted.text
          ? t("errors.sendDisabledRecover", { content: attempted.text })
          : t("errors.sendDisabledMedia"),
        type: "error",
      });
      return;
    }
    toast.add({ title: result.message || t("errors.sendMessage"), type: "error" });
  }

  const handleSendText = async (content: string, replyToId?: string) => {
    messageListRef.current?.scrollToNewest();
    const result = await sendMessage(roomId, content, replyToId);

    if (!result.success || !result.chatMessage) {
      handleSendError(result, { text: content });
      throw new Error("Failed to send message");
    }

    addArrived(result.chatMessage);
  };

  const handleSendMedia = async (
    file: File,
    caption?: string,
    replyToId?: string,
  ) => {
    messageListRef.current?.scrollToNewest();
    const requested = await outcomeOf(() =>
      requestChatMediaUpload(
        owner,
        { filename: file.name, mimeType: file.type, size: file.size },
        roomId,
      ),
    );
    if (requested.kind !== "worked") {
      const message = uploadFailureMessage(requested);
      if (message) toast.add({ title: tRoot(message), type: "error" });
      if (requested.kind === "refused" && requested.error.__typename === "RefusedError") {
        onReadAgain();
      }
      throw new Error("Request upload failed");
    }

    const { uploadUrl, uploadHeaders, resourceId } = requested.data;
    const s3Result = await uploadToS3(file, uploadUrl, uploadHeaders);
    if (!s3Result.success) {
      toast.add({ title: t("errors.sendMessage"), type: "error" });
      throw new Error("S3 upload failed");
    }

    // Auto-confirms the resource -- do NOT call confirmUpload.
    const sendResult = await sendMediaMessage(
      roomId,
      resourceId,
      caption,
      replyToId,
    );
    if (!sendResult.success || !sendResult.chatMessage) {
      const { rejectionReason } = sendResult;
      if (rejectionReason && t.has(`media.rejection.${rejectionReason}`)) {
        toast.add({ title: t(`media.rejection.${rejectionReason}`), type: "error" });
      } else {
        handleSendError(sendResult, { text: caption });
      }
      throw new Error("Send message failed");
    }

    addArrived(sendResult.chatMessage);
  };

  const handleEdit = async (messageId: string, content: string) => {
    const result = await updateMessage(messageId, content);

    if (!result.success) {
      toast.add({ title: result.message || t("errors.editMessage"), type: "error" });
      return;
    }

    const { updatedDate } = result;
    changeMessage(messageId, (message) =>
      message.__typename === "TextChatMessage" ? { ...message, content, updatedDate } : message,
    );

    if (unsent.of(roomId).edit?.messageId === messageId) closeEdit();
  };

  const handleDelete = async () => {
    if (!messageToDelete) return;

    setIsDeleting(true);
    const result = await deleteMessage(messageToDelete);

    if (!result.success) {
      toast.add({ title: result.message || t("errors.deleteMessage"), type: "error" });
      setIsDeleting(false);
      return;
    }

    const deletedDate = new Date().toISOString();
    changeMessage(messageToDelete, (message) =>
      isUserChatMessage(message) ? { ...message, deletedDate } : message,
    );

    setDeleteDialogOpen(false);
    setMessageToDelete(null);
    setIsDeleting(false);
  };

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

  const readRoomAgain = async () => {
    const roomRead = startRoomRead();
    showRoom(roomRead, await readChatRoom({ id: roomId }));
    roomRead.end();
  };

  const handleMembersChange = (change: MembersChange) => {
    changeMembers(change);
    void readRoomAgain();
  };

  const openDeleteDialog = (messageId: string) => {
    setMessageToDelete(messageId);
    setDeleteDialogOpen(true);
  };

  const currentUserMember = room?.members.edges.find(
    (edge) => edge.node.user.id === currentUserId,
  );
  const currentUserRole: ChatRoomRole | null =
    currentUserMember?.node.role || null;

  return (
    <div
      id={id}
      role="region"
      aria-label={t("conversation")}
      className="flex flex-1 flex-col overflow-hidden outline-none"
    >
      <ConversationHeader
        room={room ?? null}
        currentUserId={currentUserId}
        onToggleMembers={() => setMembersOpen((open) => !open)}
        onBack={onBack}
      />

      {shownFailure && !hasNeverLoaded ? (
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
            currentUserRole={currentUserRole}
            deletedMessageIds={deletedMessageIds}
            onReply={(replyTo) => unsent.change(roomId, { replyTo })}
            onDelete={openDeleteDialog}
            onLoadOlder={handleLoadOlder}
            hasOlderMessages={messagesPageInfo.hasPreviousPage}
            isLoadingOlder={isLoadingOlder}
            olderFailure={olderFailure}
            editingMessageId={editingMessageId}
            keptEdit={keptEdit}
            onEditChange={(messageId, content) =>
              unsent.change(roomId, { edit: { messageId, content } })
            }
            onSaveEdit={handleEdit}
            onCancelEdit={closeEdit}
          />

          {!room.viewerCan.sendMessage ? (
            <DmDisabledBanner
              message={
                room.__typename === "DirectMessageChatRoom"
                  ? undefined
                  : t("sendDisabled")
              }
            />
          ) : (
            <MessageInput
              roomId={roomId}
              unsent={unsent}
              onSendText={handleSendText}
              onSendMedia={handleSendMedia}
            />
          )}

          <DeleteMessageDialog
            open={deleteDialogOpen}
            onOpenChange={setDeleteDialogOpen}
            onConfirm={handleDelete}
            isDeleting={isDeleting}
          />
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
          {hasNeverLoaded ? (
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
          onMembersChange={handleMembersChange}
          onLeft={onLeft}
          viewerCan={room.viewerCan}
          currentUserRole={currentUserRole}
        />
      ) : null}
    </div>
  );
}

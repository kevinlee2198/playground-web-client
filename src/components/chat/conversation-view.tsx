"use client";

import {
  deleteMessage,
  sendMediaMessage,
  sendMessage,
  updateMessage,
} from "@/app/[locale]/chat/actions";
import { requestChatMediaUpload } from "@/app/[locale]/upload/actions";
import { usePageSubject } from "@/components/auth/page-person";
import { toast } from "@/components/ui/toast";
import { TypographyMuted } from "@/components/ui/typography";
import type { ChatRoomRole } from "@/graphql/enums.generated";
import { outcomeOf } from "@/hooks/use-change";
import { useConversationRoom } from "@/hooks/use-conversation-room";
import { type ReconnectRead, useConversationThread } from "@/hooks/use-conversation-thread";
import { uploadToS3 } from "@/lib/s3-upload";
import type { ChatEvent } from "@/lib/types/chat-event";
import { isUserChatMessage, type UserChatMessage } from "@/lib/types/chat-guards";
import { uploadFailureMessage } from "@/lib/upload-file";
import { useTranslations } from "next-intl";
import {
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
} from "react";
import { addMembers, type MembersChange, removeMemberOf } from "./chat-members";
import { ConversationHeader } from "./conversation-header";
import { readChatRoom, readMessages } from "./conversation-reads";
import { DeleteMessageDialog } from "./delete-message-dialog";
import { DmDisabledBanner } from "./dm-disabled-banner";
import { MemberListPanel } from "./member-list-panel";
import { MessageInput } from "./message-input";
import { MessageList, type MessageListHandle } from "./message-list";
import type { ChatMessageFragment } from "./message-list.generated";
import type { MessagesPage } from "./message-thread";

interface ConversationViewProps {
  roomId: string;
  currentUserId: string;
  onBack: () => void;
  onLeft: () => void;
  onLastMessageUpdate: (roomId: string, message: ChatMessageFragment) => void;
  subscribeToEvents: (listener: (event: ChatEvent) => void) => () => void;
  reconnectCounter: number;
}

function didUserMessageChange(
  prev: ChatMessageFragment | undefined,
  next: ChatMessageFragment,
): boolean {
  if (!prev) return true;
  if (!isUserChatMessage(prev) || !isUserChatMessage(next)) return true;
  return (
    prev.updatedDate !== next.updatedDate ||
    prev.deletedDate !== next.deletedDate
  );
}

export function ConversationView({
  roomId,
  currentUserId,
  onBack,
  onLeft,
  onLastMessageUpdate,
  subscribeToEvents,
  reconnectCounter,
}: ConversationViewProps) {
  const t = useTranslations("chat");
  const tRoot = useTranslations();
  const owner = usePageSubject();

  const { room, changeMembers, closeSending, startRoomRead } = useConversationRoom();
  const {
    thread,
    addArrived,
    applyLiveChange,
    changeMessage,
    startFirstRead,
    startReconnectRead,
    startOlderRead,
  } = useConversationThread();
  const { edges: messages, pageInfo: messagesPageInfo } = thread;
  const [replyTo, setReplyTo] = useState<UserChatMessage | null>(null);
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingOlder, setIsLoadingOlder] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [messageToDelete, setMessageToDelete] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [membersOpen, setMembersOpen] = useState(false);

  const messageListRef = useRef<MessageListHandle>(null);

  const deletedMessageIds = useMemo(
    () =>
      new Set(
        messages
          .filter((e) => isUserChatMessage(e.node) && e.node.deletedDate)
          .map((e) => e.node.id),
      ),
    [messages],
  );

  const abandonEdit = useEffectEvent(() => {
    setEditingMessageId(null);
    toast.add({ title: t("notices.editingInterrupted"), type: "info" });
  });

  useEffect(() => {
    const reading = new AbortController();
    const { signal } = reading;
    const roomRead = startRoomRead();
    const messagesRead = startFirstRead();

    const fetchData = async () => {
      try {
        const [roomData, messagesData] = await Promise.all([
          readChatRoom(roomId, signal),
          readMessages(roomId, { signal }),
        ]);
        if (signal.aborted) return;

        if (roomData) {
          roomRead.show(roomData);
        } else if (!roomRead.isOutdated()) {
          toast.add({ title: t("errors.roomNotFound"), type: "error" });
        }
        if (messagesData) messagesRead.show(messagesData);
      } catch (error) {
        if (signal.aborted || roomRead.isOutdated()) return;
        console.error("Failed to load conversation:", error);
        toast.add({ title: t("errors.loadMessages"), type: "error" });
      } finally {
        roomRead.end();
        messagesRead.end();
        if (!signal.aborted) setIsLoading(false);
      }
    };

    fetchData();
    return () => reading.abort();
  }, [roomId, t, startRoomRead, startFirstRead]);

  const handleIncomingEvent = useEffectEvent((event: ChatEvent) => {
    if (event.chatRoomId !== roomId) return;

    switch (event.__typename) {
      case "ChatMessageSentEvent":
        addArrived(event.chatMessage);
        break;
      case "ChatMessageUpdatedEvent": {
        const message = event.chatMessage;
        applyLiveChange(message);
        if (message.id === editingMessageId) abandonEdit();
        break;
      }
      case "ChatMessageDeletedEvent": {
        const message = event.chatMessage;
        applyLiveChange(message);
        if (message.id === editingMessageId) abandonEdit();
        setReplyTo((r) =>
          r && r.id === message.id
            ? { ...r, deletedDate: new Date().toISOString() }
            : r,
        );
        break;
      }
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

  const showReconnectPage = useEffectEvent((read: ReconnectRead, page: MessagesPage) => {
    const next = read.show(page, thread);
    if (!next || !editingMessageId) return;
    const shown = messages.find(({ node }) => node.id === editingMessageId)?.node;
    const kept = next.edges.find(({ node }) => node.id === editingMessageId)?.node;
    if (kept ? didUserMessageChange(shown, kept) : shown) abandonEdit();
  });

  useEffect(() => {
    if (reconnectCounter === 0) return;

    const reading = new AbortController();
    const { signal } = reading;
    const roomRead = startRoomRead();
    const messagesRead = startReconnectRead();

    const reconnect = async () => {
      const [messagesData, roomData] = await Promise.all([
        readMessages(roomId, { signal }),
        readChatRoom(roomId, signal),
      ]);
      if (signal.aborted) return;

      if (roomData && roomRead.show(roomData)) setIsLoading(false);
      if (messagesData) showReconnectPage(messagesRead, messagesData);
    };

    reconnect()
      .catch((error: unknown) => {
        if (!signal.aborted) throw error;
      })
      .finally(() => {
        roomRead.end();
        messagesRead.end();
      });
    return () => reading.abort();
  }, [reconnectCounter, roomId, startRoomRead, startReconnectRead]);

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

    const sent = result.chatMessage;
    addArrived(sent);

    onLastMessageUpdate(roomId, sent);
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
        await readRoomAgain();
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

    const sent = sendResult.chatMessage;
    addArrived(sent);

    onLastMessageUpdate(roomId, sent);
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

    setEditingMessageId(null);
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

  const handleLoadOlder = async (): Promise<boolean> => {
    if (!messagesPageInfo?.hasPreviousPage || isLoadingOlder) return true;

    const olderRead = startOlderRead();
    const { signal } = olderRead;
    setIsLoadingOlder(true);
    try {
      const result = await readMessages(roomId, {
        before: messagesPageInfo.startCursor || undefined,
        signal,
      });
      if (signal.aborted) return true;
      if (!result) return false;
      olderRead.show(result);
      return true;
    } catch (error) {
      if (signal.aborted) return true;
      throw error;
    } finally {
      setIsLoadingOlder(false);
    }
  };

  const readRoomAgain = async () => {
    const roomRead = startRoomRead();
    try {
      const roomData = await readChatRoom(roomId);
      if (roomData) roomRead.show(roomData);
    } finally {
      roomRead.end();
    }
  };

  const handleMembersChange = async (change: MembersChange) => {
    changeMembers(change);
    await readRoomAgain();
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

  if (isLoading) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <TypographyMuted>{tRoot("common.pending.loading")}</TypographyMuted>
      </div>
    );
  }

  if (!room) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-2">
        <TypographyMuted>{t("errors.roomNotFound")}</TypographyMuted>
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <ConversationHeader
        room={room}
        currentUserId={currentUserId}
        onToggleMembers={() => setMembersOpen((open) => !open)}
        onBack={onBack}
      />

      <MessageList
        ref={messageListRef}
        messages={messages}
        currentUserId={currentUserId}
        currentUserRole={currentUserRole}
        deletedMessageIds={deletedMessageIds}
        onReply={(message) => setReplyTo(message)}
        onDelete={openDeleteDialog}
        onLoadOlder={handleLoadOlder}
        hasOlderMessages={messagesPageInfo?.hasPreviousPage || false}
        isLoadingOlder={isLoadingOlder}
        editingMessageId={editingMessageId}
        onStartEdit={(messageId) => setEditingMessageId(messageId)}
        onSaveEdit={handleEdit}
        onCancelEdit={() => setEditingMessageId(null)}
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
          onSendText={handleSendText}
          onSendMedia={handleSendMedia}
          replyTo={replyTo}
          onClearReply={() => setReplyTo(null)}
        />
      )}

      <DeleteMessageDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        onConfirm={handleDelete}
        isDeleting={isDeleting}
      />

      <MemberListPanel
        open={membersOpen}
        onOpenChange={setMembersOpen}
        roomId={roomId}
        members={room.members.edges}
        currentUserId={currentUserId}
        isDirectMessage={room.__typename === "DirectMessageChatRoom"}
        onMembersChange={handleMembersChange}
        onLeft={onLeft}
        viewerCan={room.viewerCan}
        currentUserRole={currentUserRole}
      />
    </div>
  );
}

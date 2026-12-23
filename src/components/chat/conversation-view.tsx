"use client";

import {
  deleteMessage,
  loadChatRoom,
  loadMessages,
  sendMediaMessage,
  sendMessage,
  updateMessage,
} from "@/app/[locale]/chat/actions";
import { requestChatMediaUpload } from "@/app/[locale]/upload/actions";
import { toast } from "@/components/ui/toast";
import { TypographyMuted } from "@/components/ui/typography";
import type { Edge, PageInfo } from "@/lib/graphql-connection";
import type { ChatRoomRole } from "@/graphql/enums.generated";
import { uploadToS3 } from "@/lib/s3-upload";
import type {
  ChatMessageNode,
  ChatRoomDetailNode,
  ChatRoomMemberNode,
  ChatUser,
  UserChatMessageNode,
} from "@/lib/types/chat";
import type { ChatEvent } from "@/lib/types/chat-event";
import { isUserChatMessage } from "@/lib/types/chat-guards";
import { uploadFailureReason, type UploadFailureReason } from "@/lib/upload-errors";
import { getMaxSizeLabel } from "@/lib/upload-validation";
import { useTranslations } from "next-intl";
import {
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
} from "react";
import { hasReconnectGap, reconcileMessages } from "./chat-thread-utils";
import { ConversationHeader } from "./conversation-header";
import { DeleteMessageDialog } from "./delete-message-dialog";
import { DmDisabledBanner } from "./dm-disabled-banner";
import { MemberListPanel } from "./member-list-panel";
import { MessageInput } from "./message-input";
import { MessageList, type MessageListHandle } from "./message-list";

const UPLOAD_ERROR_KEYS = {
  invalidType: "common.errors.invalidFileType",
  fileTooLarge: "common.errors.fileTooLarge",
  uploadRateLimited: "common.errors.uploadRateLimited",
  notPermitted: "chat.media.errors.notPermitted",
  targetUnavailable: "chat.media.errors.targetUnavailable",
  targetNotFound: "chat.media.errors.targetNotFound",
} as const satisfies Record<UploadFailureReason, string>;

interface ConversationViewProps {
  roomId: string;
  currentUser: ChatUser;
  onBack: () => void;
  onLastMessageUpdate: (roomId: string, message: ChatMessageNode) => void;
  subscribeToEvents: (listener: (event: ChatEvent) => void) => () => void;
  reconnectCounter: number;
}

function insertEdgeSorted(
  prev: Edge<ChatMessageNode>[],
  newEdge: Edge<ChatMessageNode>,
): Edge<ChatMessageNode>[] {
  const insertIndex = prev.findIndex(
    (edge) =>
      new Date(edge.node.createdDate).getTime() >
      new Date(newEdge.node.createdDate).getTime(),
  );
  if (insertIndex === -1) {
    return [...prev, newEdge];
  }
  const next = [...prev];
  next.splice(insertIndex, 0, newEdge);
  return next;
}

function appendMessage(
  prev: Edge<ChatMessageNode>[],
  message: ChatMessageNode,
): Edge<ChatMessageNode>[] {
  if (prev.some((edge) => edge.node.id === message.id)) {
    return prev;
  }
  return insertEdgeSorted(prev, { cursor: message.id, node: message });
}

function replaceMessageNode(
  prev: Edge<ChatMessageNode>[],
  message: ChatMessageNode,
): Edge<ChatMessageNode>[] {
  return prev.map((edge) =>
    edge.node.id === message.id ? { ...edge, node: message } : edge,
  );
}

function withMembers(
  room: ChatRoomDetailNode,
  edges: Edge<ChatRoomMemberNode>[],
): ChatRoomDetailNode {
  return { ...room, members: { ...room.members, edges } };
}

function didUserMessageChange(
  prev: ChatMessageNode | undefined,
  next: ChatMessageNode,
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
  currentUser,
  onBack,
  onLastMessageUpdate,
  subscribeToEvents,
  reconnectCounter,
}: ConversationViewProps) {
  const t = useTranslations("chat");
  const tRoot = useTranslations();

  const [room, setRoom] = useState<ChatRoomDetailNode | null>(null);
  const [messages, setMessages] = useState<Edge<ChatMessageNode>[]>([]);
  const [messagesPageInfo, setMessagesPageInfo] = useState<PageInfo | null>(
    null,
  );
  const [replyTo, setReplyTo] = useState<UserChatMessageNode | null>(null);
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [canMessage, setCanMessage] = useState(true);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingOlder, setIsLoadingOlder] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [messageToDelete, setMessageToDelete] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [membersOpen, setMembersOpen] = useState(false);

  const messageListRef = useRef<MessageListHandle>(null);

  const messagesRef = useRef(messages);
  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);
  const editingMessageIdRef = useRef(editingMessageId);
  useEffect(() => {
    editingMessageIdRef.current = editingMessageId;
  }, [editingMessageId]);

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
    const fetchData = async () => {
      try {
        const [roomData, messagesData] = await Promise.all([
          loadChatRoom(roomId),
          loadMessages(roomId, 25),
        ]);

        if (!roomData) {
          toast.add({ title: t("errors.roomNotFound"), type: "error" });
          return;
        }

        setRoom(roomData);

        setCanMessage(roomData.viewerCan.sendMessage);

        if (messagesData) {
          setMessages(messagesData.edges);
          setMessagesPageInfo(messagesData.pageInfo);
        }
      } catch (error) {
        console.error("Failed to load conversation:", error);
        toast.add({ title: t("errors.loadMessages"), type: "error" });
      } finally {
        setIsLoading(false);
      }
    };

    fetchData();
  }, [roomId, t]);

  const handleIncomingEvent = useEffectEvent((event: ChatEvent) => {
    if (event.chatRoomId !== roomId) return;

    switch (event.__typename) {
      case "ChatMessageSentEvent":
        setMessages((prev) => appendMessage(prev, event.chatMessage));
        break;
      case "ChatMessageUpdatedEvent": {
        const message = event.chatMessage;
        setMessages((prev) => replaceMessageNode(prev, message));
        if (message.id === editingMessageIdRef.current) abandonEdit();
        break;
      }
      case "ChatMessageDeletedEvent": {
        const message = event.chatMessage;
        setMessages((prev) => replaceMessageNode(prev, message));
        if (message.id === editingMessageIdRef.current) abandonEdit();
        setReplyTo((r) =>
          r && r.id === message.id
            ? { ...r, deletedDate: new Date().toISOString() }
            : r,
        );
        break;
      }
      case "ChatRoomMemberAddedEvent": {
        const member = event.member;
        setRoom((r) => {
          if (!r || r.members.edges.some((e) => e.node.id === member.id)) return r;
          return withMembers(r, [...r.members.edges, { cursor: member.id, node: member }]);
        });
        break;
      }
      case "ChatRoomMemberRemovedEvent":
        setRoom((r) =>
          r && withMembers(r, r.members.edges.filter((e) => e.node.user.id !== event.userId)),
        );
        break;
    }
  });

  useEffect(
    () => subscribeToEvents(handleIncomingEvent),
    [subscribeToEvents],
  );

  useEffect(() => {
    if (reconnectCounter === 0) return;

    let cancelled = false;

    const reconnect = async () => {
      const [messagesData, roomData] = await Promise.all([
        loadMessages(roomId, 25),
        loadChatRoom(roomId),
      ]);
      if (cancelled) return;

      if (roomData) {
        setRoom(roomData);
        setCanMessage(roomData.viewerCan.sendMessage);
      }

      if (messagesData) {
        const prevEdges = messagesRef.current;
        const prevById = new Map(prevEdges.map((e) => [e.node.id, e.node]));
        const gap = hasReconnectGap(prevEdges, messagesData.edges);

        if (gap) {
          const oldestIncoming = Date.parse(
            messagesData.edges[0]?.node.createdDate ?? "",
          );
          setMessages((prev) =>
            reconcileMessages(
              prev.filter(
                (e) => Date.parse(e.node.createdDate) >= oldestIncoming,
              ),
              messagesData.edges,
            ),
          );
          setMessagesPageInfo(messagesData.pageInfo);
        } else {
          setMessages((prev) => reconcileMessages(prev, messagesData.edges));
        }

        const editingId = editingMessageIdRef.current;
        if (editingId) {
          const next = messagesData.edges.find(
            (e) => e.node.id === editingId,
          )?.node;
          if (next) {
            if (didUserMessageChange(prevById.get(editingId), next)) {
              abandonEdit();
            }
          } else if (gap && prevById.has(editingId)) {
            abandonEdit();
          }
        }
      }
    };

    reconnect();
    return () => {
      cancelled = true;
    };
  }, [reconnectCounter, roomId]);

  function handleSendError(
    result: { errorType?: string; message?: string },
    attempted: { text?: string },
  ) {
    if (result.errorType === "MutualFollowRequiredError") {
      setCanMessage(false);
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
    setMessages((prev) => appendMessage(prev, sent));

    onLastMessageUpdate(roomId, sent);
  };

  const handleSendMedia = async (
    file: File,
    caption?: string,
    replyToId?: string,
  ) => {
    messageListRef.current?.scrollToNewest();
    const uploadResult = await requestChatMediaUpload(
      file.name,
      file.type,
      file.size,
      roomId,
    );
    if (!uploadResult.success) {
      const reason = uploadFailureReason(uploadResult);
      toast.add({
        title: reason
          ? tRoot(UPLOAD_ERROR_KEYS[reason], {
              limit: getMaxSizeLabel(file.type),
              seconds: String(uploadResult.retryAfterSeconds ?? 60),
            })
          : uploadResult.message || t("errors.sendMessage"),
        type: "error",
      });
      throw new Error("Request upload failed");
    }

    const s3Result = await uploadToS3(
      file,
      uploadResult.uploadUrl,
      uploadResult.uploadHeaders,
    );
    if (!s3Result.success) {
      toast.add({ title: t("errors.sendMessage"), type: "error" });
      throw new Error("S3 upload failed");
    }

    // Auto-confirms the resource -- do NOT call confirmUpload.
    const sendResult = await sendMediaMessage(
      roomId,
      uploadResult.resourceId,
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
    setMessages((prev) => appendMessage(prev, sent));

    onLastMessageUpdate(roomId, sent);
  };

  const handleEdit = async (messageId: string, content: string) => {
    const result = await updateMessage(messageId, content);

    if (!result.success) {
      toast.add({ title: result.message || t("errors.editMessage"), type: "error" });
      return;
    }

    setMessages((prev) =>
      prev.map((edge) => {
        if (
          edge.node.id === messageId &&
          edge.node.__typename === "TextChatMessage"
        ) {
          return {
            ...edge,
            node: {
              ...edge.node,
              content,
              updatedDate: new Date().toISOString(),
            },
          };
        }
        return edge;
      }),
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

    setMessages((prev) =>
      prev.map((edge) => {
        if (edge.node.id === messageToDelete && isUserChatMessage(edge.node)) {
          return {
            ...edge,
            node: {
              ...edge.node,
              deletedDate: new Date().toISOString(),
            },
          };
        }
        return edge;
      }),
    );

    setDeleteDialogOpen(false);
    setMessageToDelete(null);
    setIsDeleting(false);
  };

  const handleLoadOlder = async (): Promise<boolean> => {
    if (!messagesPageInfo?.hasPreviousPage || isLoadingOlder) return true;

    setIsLoadingOlder(true);
    try {
      const result = await loadMessages(
        roomId,
        25,
        messagesPageInfo.startCursor || undefined,
      );
      if (!result) return false;
      setMessages((prev) => [...result.edges, ...prev]);
      setMessagesPageInfo(result.pageInfo);
      return true;
    } finally {
      setIsLoadingOlder(false);
    }
  };

  const refreshRoom = async () => {
    const next = await loadChatRoom(roomId);
    if (next) setRoom(next);
  };

  const handleMembersChange = (members: Edge<ChatRoomMemberNode>[]) => {
    setRoom((r) => r && withMembers(r, members));
  };

  const openDeleteDialog = (messageId: string) => {
    setMessageToDelete(messageId);
    setDeleteDialogOpen(true);
  };

  const currentUserMember = room?.members.edges.find(
    (edge) => edge.node.user.id === currentUser.id,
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
        currentUserId={currentUser.id}
        onToggleMembers={() => setMembersOpen((open) => !open)}
        onBack={onBack}
      />

      <MessageList
        ref={messageListRef}
        messages={messages}
        currentUserId={currentUser.id}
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

      {!canMessage ? (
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
        currentUserId={currentUser.id}
        isDirectMessage={room.__typename === "DirectMessageChatRoom"}
        onMembersChange={handleMembersChange}
        viewerCan={room.viewerCan}
        onRoomRefresh={refreshRoom}
        currentUserRole={currentUserRole}
      />
    </div>
  );
}

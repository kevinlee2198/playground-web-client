"use client";

import {
  Attachment,
  AttachmentActions,
  AttachmentContent,
  AttachmentDescription,
  AttachmentMedia,
  AttachmentTitle,
  AttachmentTrigger,
} from "@/components/ui/attachment";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Bubble, BubbleContent } from "@/components/ui/bubble";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field";
import {
  Message,
  MessageAvatar,
  MessageContent,
  MessageFooter,
  MessageHeader,
} from "@/components/ui/message";
import { useFocusAfterClosing } from "@/hooks/use-focus-after-closing";
import { CHAT_MESSAGE_MAX_LENGTH } from "@/lib/constants";
import type { UserChatMessage } from "@/features/chat/chat-guards";
import { formatFileSize, isVideoMimeType } from "@/lib/upload/upload-validation";
import { cn, getInitials } from "@/lib/utils";
import { Download, FileIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useId, useState } from "react";
import { formatMessageTime, messageToSend } from "./chat-utils";
import { MessageActionsMenu } from "./message-actions-menu";
import type { ChatResourceFragment } from "./message-bubble.generated";
import { getReplyPreviewContent } from "./message-preview-utils";
import { MessageTextarea } from "./message-textarea";
import { ReplyPreview } from "./reply-preview";

function MediaContent({ resource }: { resource: ChatResourceFragment }) {
  const tCommon = useTranslations("common");

  if (resource.__typename === "ImageResource") {
    return (
      <a
        href={resource.downloadUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="block"
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- user-uploaded image hosted on the backend file server; converting to next/image requires adding images.remotePatterns in next.config and handling unknown intrinsic dimensions */}
        <img
          src={resource.thumbnailUrl ?? resource.downloadUrl}
          alt={resource.filename}
          className="max-h-64 rounded-md object-cover"
        />
      </a>
    );
  }

  if (isVideoMimeType(resource.mimeType)) {
    return (
      <video
        controls
        preload="metadata"
        className="max-h-64 max-w-full rounded-md"
        src={resource.downloadUrl}
      >
        {tCommon("errors.videoNotSupported")}
      </video>
    );
  }

  return (
    <Attachment state="done">
      <AttachmentTrigger
        render={
          <a
            href={resource.downloadUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={resource.filename}
          />
        }
      />
      <AttachmentMedia variant="icon">
        <FileIcon />
      </AttachmentMedia>
      <AttachmentContent>
        <AttachmentTitle>{resource.filename}</AttachmentTitle>
        <AttachmentDescription>
          {formatFileSize(resource.size)}
        </AttachmentDescription>
      </AttachmentContent>
      <AttachmentActions>
        <Download aria-hidden="true" className="size-4 opacity-70" />
      </AttachmentActions>
    </Attachment>
  );
}

interface MessageBubbleProps {
  message: UserChatMessage;
  isOwn: boolean;
  isGroupStart: boolean;
  canSendMessage: boolean;
  canModerateMessages: boolean;
  isEditing: boolean;
  isSavingEdit: boolean;
  keptEdit?: string;
  deletedMessageIds: ReadonlySet<string>;
  onReply: () => void;
  onEditChange: (content: string) => void;
  onSaveEdit: (content: string) => void;
  onCancelEdit: () => void;
  onDelete: () => void;
  onScrollToReply: (messageId: string) => void;
}

export function MessageBubble({
  message,
  isOwn,
  isGroupStart,
  canSendMessage,
  canModerateMessages,
  isEditing,
  isSavingEdit,
  keptEdit,
  deletedMessageIds,
  onReply,
  onEditChange,
  onSaveEdit,
  onCancelEdit,
  onDelete,
  onScrollToReply,
}: MessageBubbleProps) {
  const t = useTranslations("chat.message");
  const tTime = useTranslations("chat.time");
  const tCommon = useTranslations("common");
  const locale = useLocale();
  const errorId = useId();
  const messageElementId = `message-${message.id}`;
  const menuButtonRef = useFocusAfterClosing(isEditing, messageElementId);
  const timeLabels = {
    yesterdayWithTime: (time: string) => tTime("yesterdayWithTime", { time }),
  };
  const [editContent, setEditContent] = useState(
    keptEdit ?? (message.__typename === "TextChatMessage" ? (message.content ?? "") : ""),
  );

  const isDeleted = message.deletedDate !== null;
  const isTextMessage = message.__typename === "TextChatMessage";
  const displayName = message.user.displayName;
  const initials = getInitials(message.user);
  const time = formatMessageTime(message.createdDate, locale, timeLabels);

  const { trimmed, isOverLimit } = messageToSend(editContent);
  const canSaveEdit = canSendMessage && !isSavingEdit && !isOverLimit;

  const handleSaveEdit = () => {
    if (!canSaveEdit) return;
    if (trimmed && isTextMessage && trimmed !== message.content) {
      onSaveEdit(trimmed);
    } else {
      onCancelEdit();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSaveEdit();
    } else if (e.key === "Escape" && !isSavingEdit) {
      onCancelEdit();
    }
  };

  function renderBody() {
    if (isDeleted) {
      return <div>{t("deleted")}</div>;
    }

    if (message.__typename === "TextChatMessage") {
      if (isEditing) {
        return (
          <div className="flex flex-col gap-2">
            <MessageTextarea
              value={editContent}
              onChange={(e) => {
                setEditContent(e.target.value);
                onEditChange(e.target.value);
              }}
              onKeyDown={handleKeyDown}
              readOnly={isSavingEdit}
              aria-label={t("editMessage")}
              aria-invalid={isOverLimit || undefined}
              aria-describedby={isOverLimit ? errorId : undefined}
              autoFocus
            />
            {isOverLimit && (
              <FieldError id={errorId}>
                {tCommon("errors.tooLong", { max: CHAT_MESSAGE_MAX_LENGTH })}
              </FieldError>
            )}
            <div className="flex gap-2">
              <Button
                size="sm"
                onClick={handleSaveEdit}
                disabled={!canSaveEdit}
                focusableWhenDisabled
              >
                {tCommon("actions.save")}
              </Button>
              <Button size="sm" variant="outline" onClick={onCancelEdit} disabled={isSavingEdit}>
                {tCommon("actions.cancel")}
              </Button>
            </div>
          </div>
        );
      }

      return (
        <>
          <div className="whitespace-pre-wrap break-words">
            {message.content}
          </div>
          {message.updatedDate && (
            <span className="ml-2 text-xs opacity-70">{t("edited")}</span>
          )}
        </>
      );
    }

    return (
      <div className="space-y-2">
        {message.resource ? (
          <MediaContent resource={message.resource} />
        ) : (
          <div>{t("fileMissing")}</div>
        )}
        {message.caption && (
          <div className="whitespace-pre-wrap break-words">
            {message.caption}
          </div>
        )}
      </div>
    );
  }

  return (
    <Message
      align={isOwn ? "end" : "start"}
      id={messageElementId}
      tabIndex={isDeleted ? -1 : undefined}
    >
      {!isOwn &&
        (isGroupStart ? (
          <MessageAvatar>
            <Avatar size="sm">
              <AvatarFallback>{initials}</AvatarFallback>
            </Avatar>
          </MessageAvatar>
        ) : (
          <div className="w-8 shrink-0" aria-hidden="true" />
        ))}

      <MessageContent>
        {isGroupStart && (
          <MessageHeader className="gap-2">
            <span className="truncate font-semibold text-foreground">
              {displayName}
            </span>
            <span className="shrink-0">{time}</span>
          </MessageHeader>
        )}

        <Bubble
          variant={isOwn && !isEditing ? "default" : "muted"}
          align={isOwn ? "end" : "start"}
        >
          <BubbleContent className={cn(isDeleted && "italic opacity-70")}>
            {message.replyTo && (
              <div className="mb-2">
                <ReplyPreview
                  userName={message.replyTo.user.displayName}
                  content={getReplyPreviewContent(
                    message.replyTo,
                    t,
                    deletedMessageIds,
                  )}
                  onClick={() => onScrollToReply(message.replyTo!.id)}
                />
              </div>
            )}

            {renderBody()}
          </BubbleContent>

          {!isDeleted && !isEditing && (
            <MessageActionsMenu
              ref={menuButtonRef}
              onReply={canSendMessage ? onReply : undefined}
              onEdit={
                canSendMessage && isOwn && isTextMessage
                  ? () => onEditChange(editContent)
                  : undefined
              }
              onDelete={isOwn || canModerateMessages ? onDelete : undefined}
              className={cn(
                "absolute top-0 -translate-y-1/2",
                "group-data-[align=end]/bubble:left-0 group-data-[align=end]/bubble:-translate-x-1/2",
                "group-data-[align=start]/bubble:right-0 group-data-[align=start]/bubble:translate-x-1/2",
              )}
            />
          )}
        </Bubble>

        {!isGroupStart && !isDeleted && (
          <MessageFooter className="opacity-0 group-hover/message:opacity-100 group-focus-within/message:opacity-100 transition-opacity short-window:hidden">
            {time}
          </MessageFooter>
        )}
      </MessageContent>
    </Message>
  );
}

"use client";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { TypographyMuted } from "@/components/ui/typography";
import { CHAT_MESSAGE_MAX_LENGTH } from "@/lib/constants";
import { getMaxSizeLabel, validateFile } from "@/lib/upload-validation";
import { SendHorizontal } from "lucide-react";
import { useTranslations } from "next-intl";
import { ChatAttachmentMenu } from "./chat-attachment-menu";
import { ChatAttachmentPreview } from "./chat-attachment-preview";
import { getMessagePreviewContent } from "./message-preview-utils";
import { ReplyPreview } from "./reply-preview";
import { type UnsentByRoom, useUnsent } from "./unsent";

interface MessageInputProps {
  roomId: string;
  unsent: UnsentByRoom;
  onSendText: (content: string, replyToId?: string) => Promise<void>;
  onSendMedia: (
    file: File,
    caption?: string,
    replyToId?: string,
  ) => Promise<void>;
  disabled?: boolean;
}

export function MessageInput({
  roomId,
  unsent,
  onSendText,
  onSendMedia,
  disabled,
}: MessageInputProps) {
  const t = useTranslations("chat.message");
  const tCommon = useTranslations("common");

  const { text, file, replyTo, isSending } = useUnsent(unsent, roomId, (held) => held);

  function fileError(chosen: File) {
    const validation = validateFile(chosen, "chatMedia");
    if (validation.valid) return null;
    return validation.error === "invalidType"
      ? tCommon("errors.invalidFileType")
      : tCommon("errors.fileTooLarge", { limit: getMaxSizeLabel(chosen.type) });
  }

  const trimmed = text.trim();
  const isOverLimit = text.length > CHAT_MESSAGE_MAX_LENGTH;
  const attachmentError = file && fileError(file);
  const canSend =
    !isSending &&
    !disabled &&
    !isOverLimit &&
    (file ? !attachmentError : trimmed.length > 0);

  const handleSend = async () => {
    if (!canSend) return;
    unsent.change(roomId, { isSending: true });
    try {
      if (file) {
        await onSendMedia(file, trimmed || undefined, replyTo?.id);
      } else {
        await onSendText(trimmed, replyTo?.id);
      }
      unsent.change(roomId, { text: "", file: null });
      if (unsent.of(roomId).replyTo?.id === replyTo?.id) {
        unsent.change(roomId, { replyTo: null });
      }
    } catch {
    } finally {
      unsent.change(roomId, { isSending: false });
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
  };

  return (
    <div data-slot="message-input" className="border-t bg-background p-4">
      {replyTo && (
        <div className="mb-2">
          <ReplyPreview
            userName={replyTo.user.displayName}
            content={getMessagePreviewContent(replyTo, t)}
            onDismiss={() => unsent.change(roomId, { replyTo: null })}
            dismissDisabled={isSending}
          />
        </div>
      )}

      {file && (
        <div className="mb-2">
          <ChatAttachmentPreview
            file={file}
            error={attachmentError}
            onRemove={() => unsent.change(roomId, { file: null })}
            disabled={isSending}
          />
        </div>
      )}

      <div className="flex gap-2">
        <ChatAttachmentMenu
          onFileSelected={(chosen) => unsent.change(roomId, { file: chosen })}
          disabled={disabled || isSending}
        />

        <Textarea
          value={text}
          onChange={(e) => unsent.change(roomId, { text: e.target.value })}
          onKeyDown={handleKeyDown}
          placeholder={file ? t("captionPlaceholder") : t("placeholder")}
          disabled={disabled || isSending}
          className="min-h-[60px] resize-none"
        />

        <Button
          onClick={handleSend}
          disabled={!canSend}
          size="icon"
          className="h-[60px] w-[60px] shrink-0"
          aria-label={t("send")}
        >
          {isSending ? <Spinner /> : <SendHorizontal />}
        </Button>
      </div>

      {isOverLimit && (
        <TypographyMuted className="mt-1 text-destructive">
          {file
            ? t("captionTooLong", { limit: String(CHAT_MESSAGE_MAX_LENGTH) })
            : t("messageTooLong", { limit: String(CHAT_MESSAGE_MAX_LENGTH) })}
        </TypographyMuted>
      )}
    </div>
  );
}

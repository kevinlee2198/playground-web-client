"use client";

import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { CHAT_MESSAGE_MAX_LENGTH } from "@/lib/constants";
import { getMaxSizeLabel, validateFile } from "@/lib/upload/upload-validation";
import { SendHorizontal } from "lucide-react";
import { useTranslations } from "next-intl";
import { type Ref, useId } from "react";
import { ChatAttachmentMenu } from "./chat-attachment-menu";
import { ChatAttachmentPreview } from "./chat-attachment-preview";
import { messageToSend } from "./chat-utils";
import { getMessagePreviewContent } from "./message-preview-utils";
import { MessageTextarea } from "./message-textarea";
import { ReplyPreview } from "./reply-preview";
import { type UnsentByRoom, useUnsent } from "./unsent";

export interface OutgoingMessage {
  requestId: string;
  text: string;
  file: File | null;
  replyToId: string | undefined;
}

interface MessageInputProps {
  roomId: string;
  unsent: UnsentByRoom;
  onSend: (message: OutgoingMessage) => Promise<boolean>;
  readOnly: boolean;
  fieldRef?: Ref<HTMLTextAreaElement>;
}

export function MessageInput({ roomId, unsent, onSend, readOnly, fieldRef }: MessageInputProps) {
  const t = useTranslations("chat.message");
  const tCommon = useTranslations("common");
  const errorId = useId();

  const held = useUnsent(unsent, roomId, (held) => held);
  const { text, file, replyTo, isSending } = held;

  function fileError(chosen: File) {
    const validation = validateFile(chosen, "chatMedia");
    if (validation.valid) return null;
    return validation.error === "invalidType"
      ? tCommon("errors.invalidFileType")
      : tCommon("errors.fileTooLarge", { limit: getMaxSizeLabel(chosen.type) });
  }

  const { trimmed, isOverLimit } = messageToSend(text);
  const attachmentError = file && fileError(file);
  const canSend =
    !isSending &&
    !readOnly &&
    !isOverLimit &&
    (file ? !attachmentError : trimmed.length > 0);

  const handleSend = async () => {
    if (!canSend) return;
    const requestId = held.requestId ?? crypto.randomUUID();
    unsent.change(roomId, { requestId, isSending: true });
    const isSent = await onSend({ requestId, text: trimmed, file, replyToId: replyTo?.id });
    unsent.change(roomId, { isSending: false });
    if (!isSent) return;
    unsent.change(roomId, { text: "", file: null });
    if (unsent.of(roomId).replyTo?.id === replyTo?.id) {
      unsent.change(roomId, { replyTo: null });
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
  };

  if (readOnly && !trimmed && !file) return null;

  return (
    <div
      data-slot="message-input"
      className="border-t bg-background p-4 short-window:py-2 short-window:not-focus-within:group-has-[[data-slot=bubble]_textarea]/conversation:hidden"
    >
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
        {readOnly ? null : (
          <ChatAttachmentMenu
            onFileSelected={(chosen) => unsent.change(roomId, { file: chosen })}
            disabled={isSending}
          />
        )}

        {readOnly && !trimmed ? null : (
          <MessageTextarea
            ref={fieldRef}
            value={text}
            onChange={(e) => unsent.change(roomId, { text: e.target.value })}
            onKeyDown={handleKeyDown}
            placeholder={file ? t("captionPlaceholder") : t("placeholder")}
            aria-label={readOnly ? t("unsent") : undefined}
            aria-invalid={isOverLimit || undefined}
            aria-describedby={isOverLimit ? errorId : undefined}
            readOnly={readOnly || isSending}
            className={readOnly ? "bg-muted/50" : undefined}
          />
        )}

        {readOnly ? null : (
          <Button
            onClick={handleSend}
            disabled={!canSend}
            focusableWhenDisabled
            size="icon"
            className="h-[60px] w-[60px] shrink-0"
            aria-label={tCommon("actions.send")}
          >
            {isSending ? <Spinner /> : <SendHorizontal />}
          </Button>
        )}
      </div>

      {isOverLimit && (
        <FieldError id={errorId} className="mt-1">
          {tCommon("errors.tooLong", { max: CHAT_MESSAGE_MAX_LENGTH })}
        </FieldError>
      )}
    </div>
  );
}

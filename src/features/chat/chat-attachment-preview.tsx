"use client";

import {
  Attachment,
  AttachmentAction,
  AttachmentActions,
  AttachmentContent,
  AttachmentDescription,
  AttachmentMedia,
  AttachmentTitle,
} from "@/components/ui/attachment";
import { formatFileSize, isImageMimeType } from "@/lib/upload/upload-validation";
import { Film, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback } from "react";

interface ChatAttachmentPreviewProps {
  file: File;
  error: string | null;
  onRemove: () => void;
  disabled?: boolean;
}

export function ChatAttachmentPreview({
  file,
  error,
  onRemove,
  disabled,
}: ChatAttachmentPreviewProps) {
  const t = useTranslations("chat.media");
  const showImagePreview = !error && isImageMimeType(file.type);

  const showFile = useCallback(
    (image: HTMLImageElement) => {
      const url = URL.createObjectURL(file);
      image.src = url;
      return () => URL.revokeObjectURL(url);
    },
    [file],
  );

  return (
    <Attachment state={error ? "error" : "idle"}>
      <AttachmentMedia variant={showImagePreview ? "image" : "icon"}>
        {showImagePreview ? (
          // eslint-disable-next-line @next/next/no-img-element -- it shows a blob: URL for an unsaved local file, which next/image cannot handle
          <img
            ref={showFile}
            alt=""
            className="h-full w-full object-cover"
          />
        ) : (
          <Film />
        )}
      </AttachmentMedia>

      <AttachmentContent>
        <AttachmentTitle>{file.name}</AttachmentTitle>
        <AttachmentDescription>
          {formatFileSize(file.size)}
        </AttachmentDescription>
        {error && (
          <AttachmentDescription className="text-destructive">
            {error}
          </AttachmentDescription>
        )}
      </AttachmentContent>

      <AttachmentActions>
        <AttachmentAction
          className="size-11"
          onClick={onRemove}
          disabled={disabled}
          aria-label={t("removeAttachment")}
        >
          <X />
        </AttachmentAction>
      </AttachmentActions>
    </Attachment>
  );
}

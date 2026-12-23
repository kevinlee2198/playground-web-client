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
import { Spinner } from "@/components/ui/spinner";
import { CircleAlert, X } from "lucide-react";
import { useTranslations } from "next-intl";

interface GameMediaUploadPlaceholderProps {
  filename: string;
  status: "uploading" | "error";
  onDismiss?: () => void;
}

export function GameMediaUploadPlaceholder({
  filename,
  status,
  onDismiss,
}: GameMediaUploadPlaceholderProps) {
  const t = useTranslations("game.media");
  const tCommon = useTranslations("common");

  return (
    <Attachment
      state={status}
      orientation="vertical"
      className="aspect-square w-full justify-center has-data-[slot=attachment-content]:w-full"
      aria-live="polite"
    >
      <AttachmentMedia className="aspect-auto flex-1 bg-transparent">
        {status === "error" ? <CircleAlert /> : <Spinner />}
      </AttachmentMedia>
      <AttachmentContent className="w-full text-center">
        <AttachmentTitle>{filename}</AttachmentTitle>
        <AttachmentDescription>
          {status === "error" ? t("uploadFailed") : tCommon("pending.uploading")}
        </AttachmentDescription>
      </AttachmentContent>
      {onDismiss && (
        <AttachmentActions>
          <AttachmentAction
            className="size-11"
            onClick={onDismiss}
            aria-label={t("dismissUpload", { filename })}
          >
            <X />
          </AttachmentAction>
        </AttachmentActions>
      )}
    </Attachment>
  );
}

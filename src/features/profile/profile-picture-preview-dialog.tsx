"use client";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useTranslations } from "next-intl";
import { useState } from "react";

interface ProfilePicturePreviewDialogProps {
  onClose: () => void;
  previewUrl: string;
  onPreviewError: () => void;
  onConfirm: () => void;
  isUploading: boolean;
}

export function ProfilePicturePreviewDialog({
  onClose,
  previewUrl,
  onPreviewError,
  onConfirm,
  isUploading,
}: ProfilePicturePreviewDialogProps) {
  const t = useTranslations("profile.picture");
  const tCommon = useTranslations("common");
  const [isLoaded, setIsLoaded] = useState(false);

  return (
    <Dialog open onOpenChange={isUploading ? undefined : onClose} disablePointerDismissal>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("preview.title")}</DialogTitle>
        </DialogHeader>

        <div className="flex justify-center py-4">
          {/* eslint-disable-next-line @next/next/no-img-element -- previewUrl is a blob: URL for a local file chosen via <input type="file">, which next/image cannot handle */}
          <img
            src={previewUrl}
            alt=""
            onLoad={() => setIsLoaded(true)}
            onError={onPreviewError}
            className="h-48 w-48 rounded-full object-cover"
          />
        </div>

        <div className="text-center text-sm text-muted-foreground">
          {isUploading && tCommon("pending.uploading")}
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={onClose}
            disabled={isUploading}
          >
            {tCommon("actions.cancel")}
          </Button>
          <Button onClick={onConfirm} disabled={!isLoaded || isUploading} focusableWhenDisabled>
            {isUploading && <Spinner data-icon="inline-start" />}
            {t("preview.confirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

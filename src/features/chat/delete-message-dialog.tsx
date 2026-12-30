"use client";

import { useTranslations } from "next-intl";
import { ChangeQuestion } from "@/components/playground/change-question";

interface DeleteMessageDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
  isDeleting: boolean;
  finalFocus: () => HTMLElement | null;
}

export function DeleteMessageDialog({
  open,
  onOpenChange,
  onConfirm,
  isDeleting,
  finalFocus,
}: DeleteMessageDialogProps) {
  const t = useTranslations("chat.deleteConfirm");
  const tCommon = useTranslations("common");

  return (
    <ChangeQuestion
      open={open}
      onOpenChange={onOpenChange}
      title={t("title")}
      description={t("description")}
      confirmLabel={tCommon("actions.delete")}
      confirmVariant="destructive"
      onConfirm={onConfirm}
      isSending={isDeleting}
      finalFocus={finalFocus}
    />
  );
}

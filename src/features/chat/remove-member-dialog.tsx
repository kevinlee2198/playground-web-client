"use client";

import { Spinner } from "@/components/ui/spinner";
import { useTranslations } from "next-intl";
import { ChangeQuestion } from "@/components/playground/change-question";

interface RemoveMemberDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  memberName: string;
  onConfirm: () => void;
  isRemoving: boolean;
  finalFocus: () => HTMLElement | null;
}

export function RemoveMemberDialog({
  open,
  onOpenChange,
  memberName,
  onConfirm,
  isRemoving,
  finalFocus,
}: RemoveMemberDialogProps) {
  const t = useTranslations("chat.members");
  const tCommon = useTranslations("common");

  return (
    <ChangeQuestion
      open={open}
      onOpenChange={onOpenChange}
      title={t("removeConfirmTitle")}
      description={t("removeConfirm", { name: memberName })}
      confirmLabel={
        <>
          {isRemoving && <Spinner data-icon="inline-start" />}
          {tCommon("actions.remove")}
        </>
      }
      confirmVariant="destructive"
      onConfirm={onConfirm}
      isSending={isRemoving}
      finalFocus={finalFocus}
    />
  );
}

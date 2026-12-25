"use client";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Spinner } from "@/components/ui/spinner";
import { useTranslations } from "next-intl";

interface RemovePictureDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  finalFocus: () => HTMLElement | null;
  onConfirm: () => void;
  isRemoving: boolean;
}

export function RemovePictureDialog({
  open,
  onOpenChange,
  finalFocus,
  onConfirm,
  isRemoving,
}: RemovePictureDialogProps) {
  const t = useTranslations("profile.picture.removeConfirm");
  const tCommon = useTranslations("common");

  return (
    <AlertDialog open={open} onOpenChange={isRemoving ? undefined : onOpenChange}>
      <AlertDialogContent finalFocus={finalFocus}>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("title")}</AlertDialogTitle>
          <AlertDialogDescription>{t("description")}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isRemoving}>
            {tCommon("actions.cancel")}
          </AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm} disabled={isRemoving} focusableWhenDisabled>
            {isRemoving && <Spinner data-icon="inline-start" />}
            {tCommon("actions.remove")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

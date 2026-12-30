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
import { useTranslations } from "next-intl";
import type { ComponentProps, ReactNode } from "react";

interface ChangeQuestionProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel: ReactNode;
  confirmVariant?: ComponentProps<typeof AlertDialogAction>["variant"];
  onConfirm: () => void;
  isSending: boolean;
  finalFocus: () => HTMLElement | null;
}

export function ChangeQuestion({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  confirmVariant,
  onConfirm,
  isSending,
  finalFocus,
}: ChangeQuestionProps) {
  const t = useTranslations("common");

  return (
    <AlertDialog open={open} onOpenChange={isSending ? undefined : onOpenChange}>
      <AlertDialogContent finalFocus={finalFocus}>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isSending}>{t("actions.cancel")}</AlertDialogCancel>
          <AlertDialogAction
            onClick={onConfirm}
            disabled={isSending}
            focusableWhenDisabled
            variant={confirmVariant}
          >
            {confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

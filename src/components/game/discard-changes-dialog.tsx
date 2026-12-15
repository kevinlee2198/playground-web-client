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
import { useRef } from "react";

interface DiscardChangesDialogProps {
  open: boolean;
  onKeepEditing: () => void;
  onDiscard: () => void;
  finalFocus: () => HTMLElement | boolean;
}

export function DiscardChangesDialog({ open, onKeepEditing, onDiscard, finalFocus }: DiscardChangesDialogProps) {
  const t = useTranslations("game.discard");
  const keepEditingRef = useRef<HTMLButtonElement>(null);

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onKeepEditing();
      }}
    >
      <AlertDialogContent initialFocus={keepEditingRef} finalFocus={finalFocus}>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("title")}</AlertDialogTitle>
          <AlertDialogDescription>{t("description")}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel ref={keepEditingRef} className="min-h-11 px-3">
            {t("cancel")}
          </AlertDialogCancel>
          <AlertDialogAction variant="destructive" className="min-h-11 px-3" onClick={onDiscard}>
            {t("confirm")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

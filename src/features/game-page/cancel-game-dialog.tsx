"use client";

import { cancelGame } from "@/features/game-page/actions";
import { NoteDialog } from "@/features/game-page/note-dialog";
import { useTranslations } from "next-intl";

interface CancelGameDialogProps {
  gameId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  finalFocus?: () => HTMLElement | null;
}

export function CancelGameDialog({
  gameId,
  open,
  onOpenChange,
  finalFocus,
}: CancelGameDialogProps) {
  const t = useTranslations("game");

  return (
    <NoteDialog
      open={open}
      onOpenChange={onOpenChange}
      finalFocus={finalFocus}
      title={t("cancelQuestion.title")}
      description={t("cancelQuestion.description")}
      note={t("cancelQuestion.note")}
      noteExample={t("cancelQuestion.noteExample")}
      keep={t("cancelQuestion.keep")}
      submit={t("actions.cancel")}
      submitting={t("actions.cancelling")}
      isDestructive
      act={(owner, note) => cancelGame(owner, { gameId, note: note || undefined })}
      onDone={() => onOpenChange(false)}
    />
  );
}

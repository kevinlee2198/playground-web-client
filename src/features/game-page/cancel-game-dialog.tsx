"use client";

import { cancelGame } from "@/features/game-page/actions";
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
import { FormTextareaField } from "@/components/ui/form-field";
import { useChange } from "@/hooks/use-change";
import { NOTE_MAX_LENGTH } from "@/lib/constants";
import { useForm } from "@tanstack/react-form";
import { useTranslations } from "next-intl";
import { useRef } from "react";
import { z } from "zod";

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
  const t = useTranslations("game.cancelQuestion");
  const change = useChange();
  const [isCancelling] = change;

  return (
    <AlertDialog open={open} onOpenChange={isCancelling ? undefined : onOpenChange}>
      <AlertDialogContent finalFocus={finalFocus}>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("title")}</AlertDialogTitle>
          <AlertDialogDescription>{t("description")}</AlertDialogDescription>
        </AlertDialogHeader>
        <CancelGameForm change={change} gameId={gameId} onCancelled={() => onOpenChange(false)} />
      </AlertDialogContent>
    </AlertDialog>
  );
}

interface CancelGameFormProps {
  change: ReturnType<typeof useChange>;
  gameId: string;
  onCancelled: () => void;
}

function CancelGameForm({ change: [isCancelling, send], gameId, onCancelled }: CancelGameFormProps) {
  const t = useTranslations();
  const formRef = useRef<HTMLFormElement>(null);
  const tooLong = t("common.errors.tooLong", { max: NOTE_MAX_LENGTH });

  const form = useForm({
    defaultValues: { note: "" },
    validators: { onSubmit: z.object({ note: z.string().trim().max(NOTE_MAX_LENGTH, tooLong) }) },
    onSubmitInvalid: () => formRef.current?.querySelector("textarea")?.focus(),
    onSubmit: ({ value }) =>
      send((owner) => cancelGame(owner, { gameId, note: value.note.trim() || undefined }), {
        worked: onCancelled,
      }),
  });

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
      className="flex flex-col gap-6"
    >
      <form.Field name="note">
        {(field) => (
          <FormTextareaField
            field={field}
            label={t("game.cancelQuestion.note")}
            placeholder={t("game.cancelQuestion.noteExample")}
            readOnly={isCancelling}
            rows={2}
          />
        )}
      </form.Field>
      <AlertDialogFooter>
        <AlertDialogCancel disabled={isCancelling}>
          {t("game.cancelQuestion.keep")}
        </AlertDialogCancel>
        <AlertDialogAction
          type="submit"
          variant="destructive"
          disabled={isCancelling}
          focusableWhenDisabled
        >
          {isCancelling ? t("game.actions.cancelling") : t("game.actions.cancel")}
        </AlertDialogAction>
      </AlertDialogFooter>
    </form>
  );
}

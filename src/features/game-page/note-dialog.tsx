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
import { FormTextareaField } from "@/components/ui/form-field";
import { useChange } from "@/hooks/use-change";
import { NOTE_MAX_LENGTH } from "@/lib/constants";
import type { ChangeError, Outcome, Owner } from "@/lib/graphql/change";
import { useForm } from "@tanstack/react-form";
import { useTranslations } from "next-intl";
import { useRef } from "react";
import { z } from "zod";

interface NoteDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  finalFocus?: () => HTMLElement | null;
  title: string;
  description: string;
  note: string;
  noteExample?: string;
  isRequired?: boolean;
  keep: string;
  submit: string;
  submitting: string;
  isDestructive?: boolean;
  act: (
    owner: Owner,
    note: string,
  ) => Promise<
    Outcome<unknown, ChangeError & { __typename: "RefusedError" | "RateLimitedError" }>
  >;
  onDone: () => void;
}

export function NoteDialog({
  open,
  onOpenChange,
  finalFocus,
  title,
  description,
  ...form
}: NoteDialogProps) {
  const change = useChange();
  const [isSending] = change;

  return (
    <AlertDialog open={open} onOpenChange={isSending ? undefined : onOpenChange}>
      <AlertDialogContent finalFocus={finalFocus}>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <NoteForm change={change} {...form} />
      </AlertDialogContent>
    </AlertDialog>
  );
}

type NoteFormProps = Omit<
  NoteDialogProps,
  "open" | "onOpenChange" | "finalFocus" | "title" | "description"
> & { change: ReturnType<typeof useChange> };

function NoteForm({
  change: [isSending, send],
  note: label,
  noteExample,
  isRequired = false,
  keep,
  submit,
  submitting,
  isDestructive = false,
  act,
  onDone,
}: NoteFormProps) {
  const t = useTranslations("common.errors");
  const formRef = useRef<HTMLFormElement>(null);
  const note = z
    .string()
    .trim()
    .min(isRequired ? 1 : 0, t("required"))
    .max(NOTE_MAX_LENGTH, t("tooLong", { max: NOTE_MAX_LENGTH }));

  const form = useForm({
    defaultValues: { note: "" },
    validators: { onSubmit: z.object({ note }) },
    onSubmitInvalid: () => formRef.current?.querySelector("textarea")?.focus(),
    onSubmit: ({ value }) => send((owner) => act(owner, value.note.trim()), { worked: onDone }),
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
            label={label}
            placeholder={noteExample}
            readOnly={isSending}
            rows={2}
          />
        )}
      </form.Field>
      <AlertDialogFooter>
        <AlertDialogCancel disabled={isSending}>{keep}</AlertDialogCancel>
        <AlertDialogAction
          type="submit"
          variant={isDestructive ? "destructive" : "default"}
          disabled={isSending}
          focusableWhenDisabled
        >
          {isSending ? submitting : submit}
        </AlertDialogAction>
      </AlertDialogFooter>
    </form>
  );
}

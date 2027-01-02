"use client";

import { withComplaint } from "@/components/playground/name-form";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FormTextareaField } from "@/components/ui/form-field";
import { useChange } from "@/hooks/use-change";
import { useRequestIds } from "@/hooks/use-request-ids";
import { GROUP_OR_LEAGUE_NAME_MAX_LENGTH } from "@/lib/constants";
import type { Owner } from "@/lib/graphql/change";
import { useForm } from "@tanstack/react-form";
import { useFormatter, useTranslations } from "next-intl";
import { useRef } from "react";
import type { addTeams, NewName } from "./actions";
import { firstDouble, namesIn } from "./typed-names";

interface NamesFormProps {
  submitLabel: string;
  namesThere: string[];
  add: (owner: Owner, names: NewName[]) => ReturnType<typeof addTeams>;
  onClose: () => void;
}

interface NamesDialogProps extends NamesFormProps {
  open: boolean;
  title: string;
  description: string;
  finalFocus?: () => HTMLElement | null;
}

export function NamesDialog({ open, title, description, finalFocus, ...form }: NamesDialogProps) {
  const change = useChange();
  const [isSaving] = change;

  return (
    <Dialog open={open} onOpenChange={isSaving ? undefined : form.onClose} disablePointerDismissal>
      <DialogContent finalFocus={finalFocus}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <NamesForm {...form} change={change} />
      </DialogContent>
    </Dialog>
  );
}

function NamesForm({
  submitLabel,
  namesThere,
  add,
  onClose,
  change: [isSaving, send],
}: NamesFormProps & { change: ReturnType<typeof useChange> }) {
  const t = useTranslations();
  const format = useFormatter();
  const { requestIdFor, hasRequestId, forget } = useRequestIds<string>();
  const formRef = useRef<HTMLFormElement>(null);
  const focusNames = () => formRef.current?.querySelector("textarea")?.focus();

  function problemWith(text: string) {
    const names = namesIn(text);
    if (names.length === 0) return t("common.errors.required");
    const max = GROUP_OR_LEAGUE_NAME_MAX_LENGTH;
    const tooLong = names.find((name) => name.length > max);
    if (tooLong) return t("leagues.names.tooLong", { name: tooLong, max });
    const double = firstDouble(
      names,
      namesThere.filter((name) => !hasRequestId(name.toLowerCase())),
    );
    return double && t("leagues.names.double", { name: double });
  }

  function complain(message: string) {
    form.setFieldMeta("names", withComplaint(message));
    focusNames();
  }

  const form = useForm({
    defaultValues: { names: "" },
    onSubmitInvalid: focusNames,
    onSubmit: ({ value }) => {
      const names = namesIn(value.names).map((name) => ({
        name,
        requestId: requestIdFor(name.toLowerCase()),
      }));
      send((owner) => add(owner, names), {
        worked: ({ notAdded }) => {
          if (notAdded.length === 0) return onClose();
          for (const { name } of names) {
            if (!notAdded.includes(name)) forget(name.toLowerCase());
          }
          form.setFieldValue("names", notAdded.join("\n"));
          complain(t("leagues.names.notAdded", { names: format.list(notAdded) }));
        },
        input: () => complain(t("leagues.names.check")),
      });
    },
  });

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
      className="space-y-4"
    >
      <form.Field
        name="names"
        validators={{ onSubmit: ({ value }) => problemWith(value) ?? undefined }}
      >
        {(field) => (
          <FormTextareaField
            field={field}
            label={t("leagues.names.label")}
            rows={8}
            readOnly={isSaving}
          />
        )}
      </form.Field>

      <div className="flex justify-end gap-3">
        <Button type="button" variant="outline" onClick={onClose} disabled={isSaving}>
          {t("common.actions.cancel")}
        </Button>
        <Button type="submit" disabled={isSaving} focusableWhenDisabled>
          {isSaving ? t("common.pending.saving") : submitLabel}
        </Button>
      </div>
    </form>
  );
}

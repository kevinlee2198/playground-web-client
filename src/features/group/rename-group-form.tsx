"use client";

import { Button } from "@/components/ui/button";
import { FormTextField } from "@/components/ui/form-field";
import type { useChange } from "@/hooks/use-change";
import { useForm } from "@tanstack/react-form";
import { useTranslations } from "next-intl";
import { useRef } from "react";
import { renameGroup } from "./actions";
import { groupNameSchema, nameRefused } from "./group-name-form";

interface RenameGroupFormProps {
  change: ReturnType<typeof useChange>;
  group: { id: string; name: string };
  onClose: () => void;
}

export function RenameGroupForm({
  change: [isSaving, send],
  group,
  onClose,
}: RenameGroupFormProps) {
  const t = useTranslations();
  const formRef = useRef<HTMLFormElement>(null);
  const focusName = () => formRef.current?.querySelector("input")?.focus();

  const form = useForm({
    defaultValues: { name: group.name },
    onSubmitInvalid: focusName,
    onSubmit: ({ value }) => {
      const name = value.name.trim();
      if (name === group.name) return onClose();
      send((owner) => renameGroup(owner, group.id, name), {
        worked: onClose,
        input: () => {
          form.setFieldMeta("name", nameRefused(t));
          focusName();
        },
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
      <form.Field name="name" validators={{ onSubmit: groupNameSchema(t) }}>
        {(field) => (
          <FormTextField
            field={field}
            label={t("game.answers.bring.name")}
            required
            readOnly={isSaving}
          />
        )}
      </form.Field>

      <div className="flex justify-end gap-3">
        <Button type="button" variant="outline" onClick={onClose} disabled={isSaving}>
          {t("common.actions.cancel")}
        </Button>
        <Button type="submit" disabled={isSaving} focusableWhenDisabled>
          {t(isSaving ? "common.pending.saving" : "common.actions.save")}
        </Button>
      </div>
    </form>
  );
}

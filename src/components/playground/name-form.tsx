"use client";

import { Button } from "@/components/ui/button";
import { FormTextField } from "@/components/ui/form-field";
import type { useChange } from "@/hooks/use-change";
import type { Translator } from "@/i18n/translator";
import { GROUP_OR_LEAGUE_NAME_MAX_LENGTH } from "@/lib/constants";
import type { ChangeError, Outcome, Owner } from "@/lib/graphql/change";
import { useForm, type AnyFieldApi } from "@tanstack/react-form";
import { useTranslations } from "next-intl";
import { useRef } from "react";
import { z } from "zod";

export interface NameFormProps {
  change: ReturnType<typeof useChange>;
  name: string;
  submitLabel: string;
  save: (
    owner: Owner,
    name: string,
  ) => Promise<Outcome<unknown, ChangeError & { __typename: "RefusedError" | "InputError" }>>;
  onClose: () => void;
  isPersonsName?: boolean;
}

function anyNameSchema(t: Translator) {
  return z.string().trim().min(1, t("common.errors.required"));
}

export function nameSchema(t: Translator) {
  return anyNameSchema(t).max(
    GROUP_OR_LEAGUE_NAME_MAX_LENGTH,
    t("common.errors.tooLong", { max: GROUP_OR_LEAGUE_NAME_MAX_LENGTH }),
  );
}

export function withComplaint(message: string) {
  return <TMeta extends { errorMap: object }>(meta: TMeta) => ({
    ...meta,
    errorMap: { ...meta.errorMap, onSubmit: [{ message }] },
  });
}

export function nameRefused(t: Translator) {
  return withComplaint(t("game.answers.bring.checkName"));
}

export function NameField({ field, readOnly }: { field: AnyFieldApi; readOnly: boolean }) {
  const t = useTranslations("game.answers.bring");

  return (
    <FormTextField
      field={field}
      label={t("name")}
      required
      readOnly={readOnly}
      autoComplete="off"
    />
  );
}

export function NameForm({
  change: [isSaving, send],
  name: oldName,
  submitLabel,
  save,
  onClose,
  isPersonsName = false,
}: NameFormProps) {
  const t = useTranslations();
  const formRef = useRef<HTMLFormElement>(null);
  const focusName = () => formRef.current?.querySelector("input")?.focus();

  const form = useForm({
    defaultValues: { name: oldName },
    onSubmitInvalid: focusName,
    onSubmit: ({ value }) => {
      const name = value.name.trim();
      if (name === oldName) return onClose();
      send((owner) => save(owner, name), {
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
      <form.Field
        name="name"
        validators={{ onSubmit: isPersonsName ? anyNameSchema(t) : nameSchema(t) }}
      >
        {(field) => <NameField field={field} readOnly={isSaving} />}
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

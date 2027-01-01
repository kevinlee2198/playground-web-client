"use client";

import { Button } from "@/components/ui/button";
import { FormComboboxField, FormTextField } from "@/components/ui/form-field";
import { SportType } from "@/graphql/enums.generated";
import { useChange } from "@/hooks/use-change";
import { deviceTimeZone } from "@/hooks/use-viewer-time-zone";
import { useRouter } from "@/i18n/navigation";
import { useForm } from "@tanstack/react-form";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { createGroup } from "./actions";
import { groupNameSchema, nameRefused } from "./group-name-form";

export function NewGroupForm() {
  const t = useTranslations();
  const router = useRouter();
  const [isSaving, send] = useChange();
  const [requestId] = useState(() => crypto.randomUUID());
  const formRef = useRef<HTMLFormElement>(null);
  const focusName = () => formRef.current?.querySelector("input")?.focus();

  const form = useForm({
    defaultValues: { name: "", sportType: null as SportType | null },
    onSubmitInvalid: focusName,
    onSubmit: ({ value: { name, sportType } }) =>
      send(
        (owner) =>
          createGroup(owner, {
            requestId,
            name: name.trim(),
            sportType: sportType ?? undefined,
            timezone: deviceTimeZone(),
          }),
        {
          worked: ({ group }) => router.push(`/group/${group.id}`),
          input: () => {
            form.setFieldMeta("name", nameRefused(t));
            focusName();
          },
        },
      ),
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

      <form.Field name="sportType">
        {(field) => (
          <FormComboboxField
            field={field}
            label={t("game.form.sportType")}
            readOnly={isSaving}
            placeholder={t("game.form.selectSport")}
            options={Object.values(SportType).map((sport) => ({
              value: sport,
              label: t(`sports.${sport}`),
            }))}
          />
        )}
      </form.Field>

      <div className="flex justify-end pt-2">
        <Button
          type="submit"
          disabled={isSaving}
          focusableWhenDisabled
          className="min-h-11 w-full sm:w-auto"
        >
          {isSaving ? t("common.pending.saving") : t("groups.new.submit")}
        </Button>
      </div>
    </form>
  );
}

"use client";

import { addTeamParticipant } from "@/features/game-page/participant-actions";
import { Button } from "@/components/ui/button";
import { FormTextareaField, FormTextField } from "@/components/ui/form-field";
import type { useChange } from "@/hooks/use-change";
import type { Translator } from "@/i18n/translator";
import { useForm } from "@tanstack/react-form";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "@/components/ui/toast";
import { z } from "zod";

const NAME_MAX_LENGTH = 255;
const DESCRIPTION_MAX_LENGTH = 1000;

function addTeamSchema(t: Translator) {
  return z.object({
    name: z
      .string()
      .trim()
      .min(1, t("common.errors.required"))
      .max(NAME_MAX_LENGTH, t("common.errors.tooLong", { max: NAME_MAX_LENGTH })),
    description: z
      .string()
      .max(DESCRIPTION_MAX_LENGTH, t("common.errors.tooLong", { max: DESCRIPTION_MAX_LENGTH })),
  });
}

interface AddTeamFormProps {
  change: ReturnType<typeof useChange>;
  gameId: string;
  onSuccess: () => void;
  onCancel: () => void;
}

export function AddTeamForm({
  change: [isPending, send],
  gameId,
  onSuccess,
  onCancel,
}: AddTeamFormProps) {
  const t = useTranslations();
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());

  const form = useForm({
    defaultValues: {
      name: "",
      description: "",
    },
    validators: {
      onBlur: addTeamSchema(t),
    },
    onSubmit: ({ value }) => {
      send(
        (owner) =>
          addTeamParticipant(owner, {
            requestId,
            gameId,
            name: value.name.trim(),
            description: value.description || undefined,
          }),
        {
          worked: () => {
            form.reset();
            setRequestId(crypto.randomUUID());
            onSuccess();
          },
          input: () => toast.add({ title: t("common.outcomes.failed"), type: "error" }),
        },
      );
    },
  });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        form.handleSubmit();
      }}
      className="space-y-4"
    >
      <form.Field name="name">
        {(field) => (
          <FormTextField
            field={field}
            label={t("game.participants.teamName")}
            required
            readOnly={isPending}
            placeholder={t("game.participants.teamNamePlaceholder")}
          />
        )}
      </form.Field>

      <form.Field name="description">
        {(field) => (
          <FormTextareaField
            field={field}
            label={t("game.participants.teamDescription")}
            readOnly={isPending}
            placeholder={t("game.participants.teamDescriptionPlaceholder")}
            rows={3}
          />
        )}
      </form.Field>

      <div className="flex justify-end gap-3 pt-2">
        <Button type="button" variant="outline" onClick={onCancel} disabled={isPending}>
          {t("common.actions.cancel")}
        </Button>
        <Button type="submit" disabled={isPending} focusableWhenDisabled>
          {isPending
            ? t("common.pending.saving")
            : t("game.participants.addTeam")}
        </Button>
      </div>
    </form>
  );
}

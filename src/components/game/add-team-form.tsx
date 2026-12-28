"use client";

import { addTeamParticipant } from "@/app/[locale]/game/participant-actions";
import { Button } from "@/components/ui/button";
import { FormTextareaField, FormTextField } from "@/components/ui/form-field";
import type { useChange } from "@/hooks/use-change";
import { useForm } from "@tanstack/react-form";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "@/components/ui/toast";
import { z } from "zod";

const addTeamSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Required")
    .max(255, "Team name must be 255 characters or less"),
  description: z
    .string()
    .max(1000, "Description must be 1000 characters or less"),
});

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
      onBlur: addTeamSchema,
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
            disabled={isPending}
            placeholder="Enter team name"
          />
        )}
      </form.Field>

      <form.Field name="description">
        {(field) => (
          <FormTextareaField
            field={field}
            label={t("game.participants.teamDescription")}
            disabled={isPending}
            placeholder="Enter team description (optional)"
            rows={3}
          />
        )}
      </form.Field>

      <div className="flex justify-end gap-3 pt-2">
        <Button type="button" variant="outline" onClick={onCancel} disabled={isPending}>
          {t("common.actions.cancel")}
        </Button>
        <Button type="submit" disabled={isPending}>
          {isPending
            ? t("common.pending.saving")
            : t("game.participants.addTeam")}
        </Button>
      </div>
    </form>
  );
}

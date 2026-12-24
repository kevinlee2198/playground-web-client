"use client";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { FormSelectField, FormSwitchField } from "@/components/ui/form-field";
import { Separator } from "@/components/ui/separator";
import {
  TypographyH3,
  TypographySmall,
} from "@/components/ui/typography";
import { ProfileVisibility } from "@/graphql/enums.generated";
import { updatePreferences, type UpdatePreferencesInput } from "../actions";
import { useForm } from "@tanstack/react-form";
import { useTranslations } from "next-intl";
import { useCallback, useTransition } from "react";
import { toast } from "@/components/ui/toast";
import { setServerFieldError } from "@/lib/form-server-errors";

interface PrivacySettingsFormProps {
  profileVisibility: ProfileVisibility;
  showGameHistory: boolean;
}

export function PrivacySettingsForm({
  profileVisibility,
  showGameHistory,
}: PrivacySettingsFormProps) {
  const t = useTranslations("settings");
  const [isSavePending, startSaveTransition] = useTransition();
  const [isHistoryPending, startHistoryTransition] = useTransition();

  const visibilityOptions = Object.values(ProfileVisibility).map((value) => ({
    value,
    label: t(`privacy.profileVisibilityOptions.${value}`),
  }));

  const form = useForm({
    canSubmitWhenInvalid: true,
    defaultValues: {
      profileVisibility,
      showGameHistory,
    },
    onSubmit: async ({ value }) => {
      startSaveTransition(async () => {
        const input: UpdatePreferencesInput = {};
        if (value.profileVisibility !== profileVisibility) {
          input.profileVisibility = value.profileVisibility;
        }
        if (Object.keys(input).length === 0) {
          toast.add({ title: t("saveSuccess"), type: "success" });
          return;
        }
        const result = await updatePreferences(input);
        if (result.success) {
          toast.add({ title: t("saveSuccess"), type: "success" });
        } else {
          setServerFieldError(form, result.field, t("invalidField"));
          toast.add({ title: t("saveError"), type: "error" });
        }
      });
    },
  });

  const handleGameHistoryChange = useCallback(
    (newValue: boolean) => {
      startHistoryTransition(async () => {
        const result = await updatePreferences({ showGameHistory: newValue });
        if (!result.success) {
          form.setFieldValue("showGameHistory", !newValue);
          toast.add({ title: t("saveError"), type: "error" });
        } else {
          toast.add({ title: t("saveSuccess"), type: "success" });
        }
      });
    },
    [form, t],
  );

  return (
    <div className="space-y-6">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          form.handleSubmit();
        }}
        className="space-y-4"
        aria-label={t("privacy.profileVisibilityDescription")}
      >
        <TypographyH3>
          {t("privacy.profileVisibilityDescription")}
        </TypographyH3>
        {/* Empty validators let form-core clear the server error on change/blur and on resubmit (with canSubmitWhenInvalid); do not remove. */}
        <form.Field name="profileVisibility" validators={{}}>
          {(field) => (
            <FormSelectField
              field={field}
              label={t("privacy.profileVisibility")}
              options={visibilityOptions}
            />
          )}
        </form.Field>
        <Button type="submit" disabled={isSavePending}>
          {isSavePending && <Spinner data-icon="inline-start" />}
          {t("saveChanges")}
        </Button>
      </form>

      <Separator />

      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <TypographyH3>{t("privacy.visibilityControls")}</TypographyH3>
          <TypographySmall className="text-muted-foreground">
            {t("autoSaves")}
          </TypographySmall>
        </div>

        <form.Field name="showGameHistory">
          {(field) => (
            <FormSwitchField
              field={field}
              label={t("privacy.showGameHistory")}
              description={t("privacy.showGameHistoryDescription")}
              disabled={isHistoryPending}
              onChange={handleGameHistoryChange}
            />
          )}
        </form.Field>
      </div>
    </div>
  );
}

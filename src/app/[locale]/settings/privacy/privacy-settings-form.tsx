"use client";

import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { selectedOptionValue } from "@/components/ui/form-field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/toast";
import { TypographyH3 } from "@/components/ui/typography";
import { ProfileVisibility } from "@/graphql/enums.generated";
import type { UpdateUserPreferencesInput } from "@/graphql/inputs.generated";
import { useChange } from "@/hooks/use-change";
import { cn } from "@/lib/utils";
import { useTranslations } from "next-intl";
import { useOptimistic } from "react";
import { updatePreferences } from "../actions";

const READ_ONLY = "data-readonly:cursor-not-allowed data-readonly:opacity-50";

interface PrivacySettingsFormProps {
  profileVisibility: ProfileVisibility;
  showGameHistory: boolean;
}

export function PrivacySettingsForm({
  profileVisibility,
  showGameHistory,
}: PrivacySettingsFormProps) {
  const t = useTranslations("settings");
  const visibility = useSavedSetting(profileVisibility, (value) => ({ profileVisibility: value }));
  const gameHistory = useSavedSetting(showGameHistory, (value) => ({ showGameHistory: value }));

  const visibilityOptions = Object.values(ProfileVisibility).map((value) => ({
    value,
    label: t(`privacy.profileVisibilityOptions.${value}`),
  }));

  return (
    <div className="space-y-6">
      <div className="space-y-4">
        <TypographyH3>{t("privacy.profileVisibilityDescription")}</TypographyH3>
        <Field>
          <FieldLabel htmlFor="profileVisibility">{t("privacy.profileVisibility")}</FieldLabel>
          <Select
            value={selectedOptionValue(visibilityOptions, visibility.shown)}
            onValueChange={(value, { reason }) => {
              if (value && reason === "item-press") visibility.save(value);
            }}
            readOnly={visibility.isSaving}
            items={visibilityOptions}
          >
            <SelectTrigger id="profileVisibility" className={cn("w-full", READ_ONLY)}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {visibilityOptions.map(({ value, label }) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </div>

      <Separator />

      <div className="space-y-4">
        <TypographyH3>{t("privacy.visibilityControls")}</TypographyH3>
        <Field orientation="horizontal">
          <Switch
            id="showGameHistory"
            checked={gameHistory.shown}
            onCheckedChange={gameHistory.save}
            readOnly={gameHistory.isSaving}
            aria-describedby="showGameHistory-description"
            className={READ_ONLY}
          />
          <div>
            <FieldLabel htmlFor="showGameHistory">{t("privacy.showGameHistory")}</FieldLabel>
            <FieldDescription id="showGameHistory-description">
              {t("privacy.showGameHistoryDescription")}
            </FieldDescription>
          </div>
        </Field>
      </div>
    </div>
  );
}

function useSavedSetting<T>(stored: T, inputFor: (value: T) => UpdateUserPreferencesInput) {
  const t = useTranslations("settings");
  const [isSaving, send] = useChange();
  const [shown, show] = useOptimistic(stored);

  function save(value: T) {
    send(
      (owner) => {
        show(value);
        return updatePreferences(owner, inputFor(value));
      },
      { worked: () => toast.add({ title: t("saveSuccess"), type: "success" }) },
    );
  }

  return { shown, isSaving, save };
}

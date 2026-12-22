"use client";

import { StatEntryMode } from "@/graphql/enums.generated";
import { useTranslations } from "next-intl";
import { ChoiceCardRadioGroup } from "./choice-card-radio-group";

interface StatEntryModeRadioGroupProps {
  value: StatEntryMode;
  onChange: (value: StatEntryMode) => void;
  onBlur: () => void;
  disabled?: boolean;
}

export function StatEntryModeRadioGroup(props: StatEntryModeRadioGroupProps) {
  const t = useTranslations("game.statEntryMode");

  return (
    <ChoiceCardRadioGroup
      {...props}
      legend={t("label")}
      options={Object.values(StatEntryMode).map((mode) => ({
        value: mode,
        title: t(`name.${mode}`),
        description: t(`description.${mode}`),
      }))}
    />
  );
}

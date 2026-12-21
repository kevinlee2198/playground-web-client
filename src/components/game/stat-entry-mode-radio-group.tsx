"use client";

import { StatEntryMode } from "@/lib/constants";
import { useTranslations } from "next-intl";
import { ChoiceCardRadioGroup } from "./choice-card-radio-group";

interface StatEntryModeRadioGroupProps {
  value: StatEntryMode;
  onChange: (value: StatEntryMode) => void;
  onBlur: () => void;
  disabled?: boolean;
}

const STAT_ENTRY_MODE_OPTIONS = [
  { value: StatEntryMode.OPEN, labelKey: "open", descriptionKey: "openDescription" },
  { value: StatEntryMode.SELF_REPORT, labelKey: "selfReport", descriptionKey: "selfReportDescription" },
  { value: StatEntryMode.MANAGER_ONLY, labelKey: "managerOnly", descriptionKey: "managerOnlyDescription" },
] as const;

export function StatEntryModeRadioGroup(props: StatEntryModeRadioGroupProps) {
  const t = useTranslations("game.statEntryMode");

  return (
    <ChoiceCardRadioGroup
      {...props}
      legend={t("label")}
      options={STAT_ENTRY_MODE_OPTIONS.map((option) => ({
        value: option.value,
        title: t(option.labelKey),
        description: t(option.descriptionKey),
      }))}
    />
  );
}

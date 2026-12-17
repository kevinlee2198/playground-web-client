"use client";

import { GameVisibility } from "@/lib/constants";
import { useTranslations } from "next-intl";
import { ChoiceCardRadioGroup } from "./choice-card-radio-group";

interface VisibilityRadioGroupProps {
  value: GameVisibility;
  onChange: (value: GameVisibility) => void;
  onBlur: () => void;
  disabled?: boolean;
}

const VISIBILITY_OPTIONS = [
  { value: GameVisibility.PUBLIC, labelKey: "public", descriptionKey: "publicDescription" },
  { value: GameVisibility.PROTECTED, labelKey: "protected", descriptionKey: "protectedDescription" },
  { value: GameVisibility.PRIVATE, labelKey: "private", descriptionKey: "privateDescription" },
] as const;

export function VisibilityRadioGroup(props: VisibilityRadioGroupProps) {
  const t = useTranslations("game.visibility");

  return (
    <ChoiceCardRadioGroup
      {...props}
      legend={t("label")}
      options={VISIBILITY_OPTIONS.map((option) => ({
        value: option.value,
        title: t(option.labelKey),
        description: t(option.descriptionKey),
      }))}
    />
  );
}

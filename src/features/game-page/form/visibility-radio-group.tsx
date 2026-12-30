"use client";

import { GameVisibility } from "@/graphql/enums.generated";
import { useTranslations } from "next-intl";
import { ChoiceCardRadioGroup } from "@/components/playground/choice-card-radio-group";

interface VisibilityRadioGroupProps {
  value: GameVisibility;
  onChange: (value: GameVisibility) => void;
  choices?: GameVisibility[];
  disabled?: boolean;
}

export function VisibilityRadioGroup({
  choices = Object.values(GameVisibility),
  ...props
}: VisibilityRadioGroupProps) {
  const t = useTranslations("game.visibility");

  return (
    <ChoiceCardRadioGroup
      {...props}
      legend={t("label")}
      options={choices.map((visibility) => ({
        value: visibility,
        title: t(`name.${visibility}`),
        description: t(`description.${visibility}`),
      }))}
    />
  );
}

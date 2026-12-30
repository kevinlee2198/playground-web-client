"use client";

import { GameVisibility } from "@/graphql/enums.generated";
import { useTranslations } from "next-intl";
import { ChoiceCardRadioGroup } from "@/components/playground/choice-card-radio-group";

interface VisibilityRadioGroupProps {
  value: GameVisibility;
  onChange: (value: GameVisibility) => void;
  disabled?: boolean;
}

export function VisibilityRadioGroup(props: VisibilityRadioGroupProps) {
  const t = useTranslations("game.visibility");

  return (
    <ChoiceCardRadioGroup
      {...props}
      legend={t("label")}
      options={Object.values(GameVisibility).map((visibility) => ({
        value: visibility,
        title: t(`name.${visibility}`),
        description: t(`description.${visibility}`),
      }))}
    />
  );
}

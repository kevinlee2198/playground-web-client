"use client";

import type { GameHomeFragment } from "@/features/game/game-audience.generated";
import { useAudienceName } from "@/features/game/use-audience-name";
import type { GameVisibility } from "@/graphql/enums.generated";
import { useTranslations } from "next-intl";
import { ChoiceCardRadioGroup } from "@/components/playground/choice-card-radio-group";

interface VisibilityRadioGroupProps {
  home: GameHomeFragment;
  choices: GameVisibility[];
  value: GameVisibility;
  onChange: (value: GameVisibility) => void;
  disabled?: boolean;
}

export function VisibilityRadioGroup({ home, choices, ...props }: VisibilityRadioGroupProps) {
  const t = useTranslations("game.audience");
  const audienceName = useAudienceName(home);

  return (
    <ChoiceCardRadioGroup
      key={choices.join()}
      {...props}
      legend={t("label")}
      options={choices.map((visibility) => ({
        value: visibility,
        title: audienceName(visibility),
      }))}
    />
  );
}

"use client";

import { GameAudience } from "@/features/game/game-audience";
import type { GameHomeFragment } from "@/features/game/game-audience.generated";
import { useAudienceName } from "@/features/game/use-audience-name";
import type { GameVisibility } from "@/graphql/enums.generated";
import { useTranslations } from "next-intl";
import { ChoiceCardRadioGroup } from "@/components/playground/choice-card-radio-group";

interface VisibilityFieldProps {
  home: GameHomeFragment;
  choices: GameVisibility[];
  value: GameVisibility;
  onChange: (value: GameVisibility) => void;
  disabled?: boolean;
}

export function VisibilityField({ home, choices, ...props }: VisibilityFieldProps) {
  const t = useTranslations("game.audience");
  const audienceName = useAudienceName(home);

  if (choices.length === 1) return <GameAudience game={{ ...home, visibility: props.value }} />;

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

import { TypographyMuted } from "@/components/ui/typography";
import type { SportType } from "@/graphql/enums.generated";
import type { GameMetadataFragment } from "@/graphql/game.generated";
import { getSetUnit } from "@/lib/constants";
import { type GameRules, getRules, rulesOf } from "@/features/game/game-rules";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

interface GameRulesLineProps {
  sportType: SportType;
  metadata: GameMetadataFragment;
}

export function GameRulesLine({ sportType, metadata }: GameRulesLineProps) {
  const t = useTranslations();
  const rules = rulesOf(metadata);

  const texts: Record<keyof GameRules, ReactNode> = {
    bestOf:
      rules.bestOf &&
      t("game.rules.bestOf", { unit: getSetUnit(sportType), count: rules.bestOf }),
    pointsPerGame:
      rules.pointsPerGame && t("game.rules.pointsPerGame", { points: rules.pointsPerGame }),
    pointsPerSet:
      rules.pointsPerSet && t("game.rules.pointsPerSet", { points: rules.pointsPerSet }),
    pointsPerFinalSet:
      rules.pointsPerFinalSet &&
      t("game.rules.pointsPerFinalSet", { points: rules.pointsPerFinalSet }),
    scoringType:
      rules.scoringType &&
      t.has(`game.metadata.scoringType.${rules.scoringType}`) &&
      t(`game.metadata.scoringType.${rules.scoringType}`),
    winByTwo: rules.winByTwo && t("game.rules.winByTwo"),
    tiebreakFinalSet: rules.tiebreakFinalSet && t("game.rules.tiebreakFinalSet"),
    periods: rules.periods && t("game.rules.periods", { count: rules.periods }),
    minutesPerPeriod:
      rules.minutesPerPeriod &&
      t("game.rules.minutesPerPeriod", { minutes: rules.minutesPerPeriod }),
    innings: rules.innings && t("game.rules.innings", { count: rules.innings }),
  };
  const chosen = getRules(sportType).filter(({ name }) => texts[name]);
  if (chosen.length === 0) return null;

  return (
    <ul
      role="list"
      aria-label={t("game.rules.label")}
      className="flex flex-wrap justify-center gap-x-1 text-center"
    >
      {chosen.map(({ name }, index) => (
        <TypographyMuted key={name} as="li">
          {texts[name]}
          {index < chosen.length - 1 ? <span aria-hidden="true"> ·</span> : null}
        </TypographyMuted>
      ))}
    </ul>
  );
}

import { Field, FieldContent, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Switch } from "@/components/ui/switch";
import { TypographyMuted } from "@/components/ui/typography";
import type { AnsweredGame } from "@/features/game/answers/answer-buttons";
import { GameAnswer, GameStatus } from "@/graphql/enums.generated";
import { useChange } from "@/hooks/use-change";
import { formatDayOfGame } from "@/lib/game-date";
import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";
import { setAlwaysIn } from "./actions";
import type { WeeklyGameFragment } from "./weekly-game.generated";

interface AlwaysInProps {
  weeklyGame: WeeklyGameFragment;
  answered: Record<string, AnsweredGame>;
}

export function AlwaysIn({ weeklyGame, answered }: AlwaysInProps) {
  const t = useTranslations("groups.weekly.alwaysIn");
  const format = useFormatter();
  const [isSaving, send] = useChange();
  const [isTurnedOff, setIsTurnedOff] = useState(false);
  const { id, viewerAlwaysIn, comingGames } = weeklyGame;
  const switchId = `always-in-${id}`;

  const games = comingGames
    .map((game) => {
      const own = answered[game.id];
      return own && own.revision > game.revision ? own : game;
    })
    .filter(({ gameStatus }) => gameStatus === GameStatus.SCHEDULED);

  function daysAnswered(answer: GameAnswer) {
    const days = games.filter(({ viewerAthlete }) => viewerAthlete?.answer === answer);
    return days.length > 0 ? format.list(days.map((game) => formatDayOfGame(format, game))) : null;
  }

  function whatItAnswers() {
    if (!viewerAlwaysIn && !isTurnedOff) return null;
    const daysIn = daysAnswered(GameAnswer.IN);
    const daysWaiting = daysAnswered(GameAnswer.WAITING);
    return [
      daysIn && t(viewerAlwaysIn ? "in" : "stillIn", { games: daysIn }),
      daysWaiting && t("waiting", { games: daysWaiting }),
    ]
      .filter(Boolean)
      .join(" ");
  }

  const answers = whatItAnswers();

  return (
    <div className="space-y-2">
      <Field orientation="horizontal">
        <Switch
          id={switchId}
          aria-describedby={`${switchId}-description`}
          checked={isSaving ? !viewerAlwaysIn : viewerAlwaysIn}
          readOnly={isSaving}
          onCheckedChange={(alwaysIn) =>
            send((owner) => setAlwaysIn(owner, { seriesId: id, alwaysIn }), {
              worked: () => setIsTurnedOff(!alwaysIn),
            })
          }
        />
        <FieldContent>
          <FieldLabel htmlFor={switchId}>{t("label")}</FieldLabel>
          <FieldDescription id={`${switchId}-description`}>{t("description")}</FieldDescription>
        </FieldContent>
      </Field>
      <div role="status">
        {answers ? <TypographyMuted className="text-pretty">{answers}</TypographyMuted> : null}
      </div>
    </div>
  );
}

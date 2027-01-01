"use client";

import { TypographyH2 } from "@/components/ui/typography";
import type { AnsweredGame } from "@/features/game/answers/answer-buttons";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { GroupDates, type GroupDatesProps } from "./group-dates";
import { WeeklyGame } from "./weekly-game/weekly-game";
import type { WeeklyGameFragment } from "./weekly-game/weekly-game.generated";

interface ComingGamesProps extends Omit<GroupDatesProps, "onAnswered"> {
  weeklyGames: WeeklyGameFragment[];
  today: string;
}

export function ComingGames({ weeklyGames, today, ...dates }: ComingGamesProps) {
  const t = useTranslations("groups.weekly");
  const [answered, setAnswered] = useState<Record<string, AnsweredGame>>({});

  return (
    <>
      {dates.firstPage.edges.length > 0 ? (
        <GroupDates
          {...dates}
          onAnswered={(game) => setAnswered((others) => ({ ...others, [game.id]: game }))}
        />
      ) : null}
      {weeklyGames.length > 0 ? (
        <section aria-labelledby="weekly-games" className="space-y-4">
          <TypographyH2 id="weekly-games" className="border-b-0 pb-0 text-xl">
            {t("title")}
          </TypographyH2>
          {weeklyGames.map((weeklyGame) => (
            <WeeklyGame
              key={weeklyGame.id}
              groupId={dates.list.groupId}
              weeklyGame={weeklyGame}
              answered={answered}
              today={today}
            />
          ))}
        </section>
      ) : null}
    </>
  );
}

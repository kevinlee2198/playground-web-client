import { TypographyH3, TypographyMuted } from "@/components/ui/typography";
import type { AnsweredGame } from "@/features/game/answers/answer-buttons";
import { formatCalendarDay } from "@/lib/game-date";
import { useFormatter, useTranslations } from "next-intl";
import { AlwaysIn } from "./always-in";
import { Regulars } from "./regulars";
import type { WeeklyGameFragment } from "./weekly-game.generated";

interface WeeklyGameProps {
  weeklyGame: WeeklyGameFragment;
  answered: Record<string, AnsweredGame>;
}

export function WeeklyGame({ weeklyGame, answered }: WeeklyGameProps) {
  const t = useTranslations();
  const format = useFormatter();
  const { id, name, sportType, everyWeeks, firstDay, lastDay, comingGames } = weeklyGame;
  const titleId = `weekly-game-${id}`;

  function whenItIs() {
    const when = {
      weeks: everyWeeks,
      days: format.list(weeklyGame.days.map((day) => t(`groups.weekly.day.${day}`))),
    };
    if (lastDay) {
      return t("groups.weekly.until", { ...when, day: formatCalendarDay(format, lastDay) });
    }
    if (comingGames.length > 0) return t("groups.weekly.then", when);
    return t("groups.weekly.from", { ...when, day: formatCalendarDay(format, firstDay) });
  }

  return (
    <div className="space-y-4 rounded-2xl border bg-card p-4 text-card-foreground shadow-card sm:p-5">
      <div className="space-y-1">
        <TypographyH3 id={titleId} className="text-lg wrap-anywhere">
          {name ?? t(`sports.${sportType}`)}
        </TypographyH3>
        <TypographyMuted className="text-pretty">{whenItIs()}</TypographyMuted>
      </div>
      <AlwaysIn weeklyGame={weeklyGame} answered={answered} />
      {weeklyGame.canUpdate && weeklyGame.regulars.length > 0 ? (
        <Regulars weeklyGame={weeklyGame} titleId={titleId} />
      ) : null}
    </div>
  );
}

import { buttonVariants } from "@/components/ui/button-variants";
import { TypographyH3, TypographyMuted } from "@/components/ui/typography";
import type { AnsweredGame } from "@/features/game/answers/answer-buttons";
import { Link } from "@/i18n/navigation";
import { formatCalendarDay } from "@/lib/game-date";
import { cn } from "@/lib/utils";
import { useFormatter, useTranslations } from "next-intl";
import { AlwaysIn } from "./always-in";
import { Regulars } from "./regulars";
import type { WeeklyGameFragment } from "./weekly-game.generated";

interface WeeklyGameProps {
  groupId: string;
  weeklyGame: WeeklyGameFragment;
  answered: Record<string, AnsweredGame>;
  today: string;
}

export function WeeklyGame({ groupId, weeklyGame, answered, today }: WeeklyGameProps) {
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
    if (firstDay < today) return t("groups.weekly.every", when);
    return t("groups.weekly.from", { ...when, day: formatCalendarDay(format, firstDay) });
  }

  return (
    <div className="space-y-4 rounded-2xl border bg-card p-4 text-card-foreground shadow-card sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <TypographyH3 id={titleId} className="text-lg wrap-anywhere">
            {name ?? t(`sports.${sportType}`)}
          </TypographyH3>
          <TypographyMuted className="text-pretty">{whenItIs()}</TypographyMuted>
        </div>
        {weeklyGame.canUpdate ? (
          <Link
            id={`edit-${titleId}`}
            aria-labelledby={`edit-${titleId} ${titleId}`}
            href={`/group/${groupId}/weekly-game/${id}`}
            className={cn(buttonVariants({ variant: "outline" }), "min-h-11")}
          >
            {t("common.actions.edit")}
          </Link>
        ) : null}
      </div>
      {weeklyGame.canAlwaysIn ? <AlwaysIn weeklyGame={weeklyGame} answered={answered} /> : null}
      {weeklyGame.canUpdate ? <Regulars weeklyGame={weeklyGame} titleId={titleId} /> : null}
    </div>
  );
}

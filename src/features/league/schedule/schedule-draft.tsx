import { Button } from "@/components/ui/button";
import { TypographyH2, TypographyH3, TypographyMuted } from "@/components/ui/typography";
import { SideList } from "@/features/game/score/side-list";
import { formatStartAtPlace } from "@/lib/game-date";
import { useFormatter, useTranslations } from "next-intl";
import { gamesByDay } from "../games-by-day";
import type { ScheduleDraftRowFragment } from "./schedule-draft.generated";

interface ScheduleDraftProps {
  headingId: string;
  games: ScheduleDraftRowFragment[];
  teams: { id: string; name: string }[];
  onBack: () => void;
}

export function ScheduleDraft({ headingId, games, teams, onBack }: ScheduleDraftProps) {
  const t = useTranslations("leagues.schedule.draft");
  const format = useFormatter();

  return (
    <section aria-labelledby={headingId} className="space-y-6">
      <div className="space-y-2">
        <TypographyH2 id={headingId} className="border-b-0 pb-0 text-xl">
          {t("title")}
        </TypographyH2>
        <TypographyMuted>{t("description")}</TypographyMuted>
        <Button variant="outline" className="min-h-11" onClick={onBack}>
          {t("back")}
        </Button>
      </div>

      {gamesByDay(games).map(([day, onDay]) => {
        const playing = new Set(onDay.flatMap(({ homeTeam, awayTeam }) => [homeTeam.id, awayTeam.id]));
        const free = teams.filter(({ id }) => !playing.has(id));
        return (
          <section key={day} aria-labelledby={`evening-${day}`} className="space-y-2">
            <TypographyH3 id={`evening-${day}`} className="text-lg">
              {formatStartAtPlace(format, onDay[0].localStart, "day")}
            </TypographyH3>
            <ul className="space-y-2">
              {onDay.map(({ homeTeam, awayTeam, localStart, court }) => (
                <li
                  key={homeTeam.id}
                  className="flex items-center gap-3 rounded-xl border bg-card p-3 text-card-foreground"
                >
                  <TypographyMuted className="w-16 shrink-0 tabular-nums">
                    {formatStartAtPlace(format, localStart, "clock")}
                  </TypographyMuted>
                  <div className="min-w-0 flex-1 space-y-1">
                    <SideList
                      sides={[homeTeam, awayTeam].map(({ id, name }) => ({ id, name, total: null }))}
                    />
                    {court ? (
                      <TypographyMuted className="text-xs wrap-anywhere">{court}</TypographyMuted>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
            {free.map(({ id, name }) => (
              <TypographyMuted key={id} className="wrap-anywhere">
                {t("free", { team: name })}
              </TypographyMuted>
            ))}
          </section>
        );
      })}
    </section>
  );
}

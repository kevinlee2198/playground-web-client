"use client";

import { EndOfList } from "@/components/playground/end-of-list";
import { TypographyMuted, TypographyP } from "@/components/ui/typography";
import { SportIcon } from "@/features/game/sport-icon";
import { readMyLeagues } from "@/features/league/reads/read-my-leagues";
import { useNextPages, type Page } from "@/hooks/use-next-pages";
import { Link } from "@/i18n/navigation";
import { useTranslations } from "next-intl";
import type { LeagueRowFragment } from "./my-leagues.generated";

function leagueRowId(leagueId: string) {
  return `league-${leagueId}`;
}

export function MyLeagues({ firstPage }: { firstPage: Page<{ node: LeagueRowFragment }> }) {
  const t = useTranslations("sports");
  const { edges, ...endOfList } = useNextPages(firstPage, (after) => readMyLeagues({ after }));

  return (
    <>
      <ul className="grid gap-2 sm:grid-cols-2">
        {edges.map(({ node: { id, name, sportType, currentSeason } }) => (
          <li key={id} id={leagueRowId(id)}>
            <Link
              href={`/league/${id}`}
              className="flex h-full touch-manipulation items-center gap-3 rounded-xl border bg-card p-3 text-card-foreground transition-colors hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              <SportIcon sportType={sportType} className="shrink-0" />
              <div className="min-w-0">
                <TypographyP className="font-medium wrap-anywhere">{name}</TypographyP>
                <TypographyMuted className="wrap-anywhere">
                  {[t(sportType), currentSeason?.name].filter(Boolean).join(" · ")}
                </TypographyMuted>
              </div>
            </Link>
          </li>
        ))}
      </ul>

      <EndOfList {...endOfList} headingId={leagueRowId(edges[edges.length - 1].node.id)} />
    </>
  );
}

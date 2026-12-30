"use client";

import { readSeasonGames } from "@/features/league/reads/read-season-games";
import { GameTime } from "@/features/game/game-time";
import { SideList } from "@/features/game/score/side-list";
import { totalOf } from "@/features/game/score/side-scores";
import { EndOfList } from "@/components/playground/end-of-list";
import { TypographyH2, TypographyMuted } from "@/components/ui/typography";
import { GameSort, GameStatus } from "@/graphql/enums.generated";
import { useNextPages, type Page } from "@/hooks/use-next-pages";
import { Link } from "@/i18n/navigation";
import { hasResult } from "@/lib/constants";
import { formatGameDate, isDateOnly } from "@/lib/game-date";
import { useFormatter, useTranslations } from "next-intl";
import { useId } from "react";
import { gamesByDay } from "./games-by-day";
import type { SeasonGameList } from "./season-game-lists";
import type { SeasonGameFragment } from "./season-games.generated";

function GameRow({ game }: { game: SeasonGameFragment }) {
  const t = useTranslations();
  const { gameStatus } = game;
  const showsScore =
    (gameStatus === GameStatus.IN_PROGRESS || hasResult(gameStatus)) &&
    game.sides.every(({ score }) => totalOf(score) !== null);
  const sides = game.sides.map(({ id, name, score }) => ({
    id,
    name: name || t("leagues.team.unnamed"),
    total: showsScore ? totalOf(score) : null,
  }));

  function statusText() {
    if (gameStatus === GameStatus.SCHEDULED) return null;
    if (gameStatus !== GameStatus.COMPLETE) return t(`game.status.${gameStatus}`);
    return t(showsScore ? "leagues.games.notConfirmed" : "leagues.games.noScore");
  }
  const status = statusText();

  return (
    <Link
      href={`/game/${game.id}`}
      className="flex touch-manipulation items-center gap-3 rounded-xl border bg-card p-3 text-card-foreground transition-colors hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      <div className="w-24 shrink-0">
        {isDateOnly(game) ? null : (
          <TypographyMuted className="tabular-nums">
            <GameTime game={game} style="clock" />
          </TypographyMuted>
        )}
        {status ? <TypographyMuted className="text-xs">{status}</TypographyMuted> : null}
      </div>
      <SideList sides={sides} className="min-w-0 flex-1" />
    </Link>
  );
}

function gameRowId(gameId: string) {
  return `season-game-${gameId}`;
}

interface SeasonGamesProps {
  list: SeasonGameList;
  firstPage: Page<{ node: SeasonGameFragment }>;
}

export function SeasonGames({ list, firstPage }: SeasonGamesProps) {
  const format = useFormatter();
  const id = useId();
  const { edges, ...endOfList } = useNextPages(firstPage, (after) =>
    readSeasonGames({ ...list, after }),
  );
  const days = gamesByDay(
    edges.map(({ node }) => node),
    { latestFirst: list.sort === GameSort.SCHEDULED_AT_DESC },
  );

  return (
    <>
      <div className="space-y-6">
        {days.map(([day, games]) => (
          <section key={day} aria-labelledby={`${id}-${day}`}>
            <TypographyH2 id={`${id}-${day}`} className="mb-2 border-b-0 pb-0 text-lg">
              {formatGameDate(format, games[0], "day")}
            </TypographyH2>
            <ul className="space-y-2">
              {games.map((game) => (
                <li key={game.id} id={gameRowId(game.id)}>
                  <GameRow game={game} />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <EndOfList {...endOfList} headingId={gameRowId(edges[edges.length - 1].node.id)} />
    </>
  );
}

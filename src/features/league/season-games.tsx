"use client";

import { readSeasonGames } from "@/features/league/reads/read-season-games";
import { GameTime } from "@/features/game/game-time";
import { ResultSentence } from "@/features/game/score/result-sentence";
import { statusWords } from "@/features/game/score/result-words";
import { SideList } from "@/features/game/score/side-list";
import { totalOf } from "@/features/game/score/side-scores";
import { EndOfList } from "@/components/playground/end-of-list";
import { TypographyH2, TypographyMuted } from "@/components/ui/typography";
import { GameKind, GameSort, GameStatus } from "@/graphql/enums.generated";
import { useNextPages, type Page } from "@/hooks/use-next-pages";
import { isBeforePlay } from "@/lib/constants";
import { formatGameDate, isDateOnly } from "@/lib/game-date";
import { useFormatter, useTranslations } from "next-intl";
import { useId } from "react";
import { CardLink } from "./card-link";
import { gamesByDay } from "./games-by-day";
import type { SeasonGameList } from "./season-game-lists";
import type { SeasonGameFragment } from "./season-games.generated";

function divisionsOf({ sides }: SeasonGameFragment) {
  const divisions = sides.flatMap(({ leagueTeam }) => leagueTeam?.division ?? []);
  return [...new Map(divisions.map(({ id, name }) => [id, name])).values()];
}

interface GameRowProps {
  game: SeasonGameFragment;
  withDay?: boolean;
}

export function GameRow({ game, withDay = false }: GameRowProps) {
  const t = useTranslations();
  const showsScore =
    !isBeforePlay(game.gameStatus) &&
    game.sides.every(({ score }) => totalOf(score) !== null);
  const sides = game.sides.map(({ id, name, score }) => ({
    id,
    name: name || t("leagues.team.unnamed"),
    total: showsScore ? totalOf(score) : null,
  }));

  const status = game.gameStatus === GameStatus.SCHEDULED ? null : statusWords(game, t).word;
  const isPartOf = divisionsOf(game);
  if (game.kind && game.kind !== GameKind.REGULAR) isPartOf.push(t(`game.kind.${game.kind}`));

  return (
    <CardLink href={`/game/${game.id}`}>
      <div className="w-24 shrink-0">
        {isDateOnly(game) && !withDay ? null : (
          <TypographyMuted className="tabular-nums">
            <GameTime game={game} style={withDay ? "line" : "clock"} />
          </TypographyMuted>
        )}
        {status ? <TypographyMuted className="text-xs">{status}</TypographyMuted> : null}
      </div>
      <div className="min-w-0 flex-1 space-y-1">
        <SideList sides={sides} />
        <ResultSentence game={{ ...game, sides }} nameOf={({ name }) => name} />
        {isPartOf.length > 0 ? (
          <TypographyMuted className="text-xs wrap-anywhere">{isPartOf.join(" · ")}</TypographyMuted>
        ) : null}
      </div>
    </CardLink>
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

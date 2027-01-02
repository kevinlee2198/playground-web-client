import { PageLoadError } from "@/components/playground/page-load-error";
import type { ComponentProps } from "react";
import { ComingAndEarlier } from "./coming-and-earlier";
import { NothingYet } from "./nothing-yet";
import { loadSeasonGames } from "./reads/load-season-games";
import { seasonGameLists, type SeasonGameList, type SeasonGamesOf } from "./season-game-lists";
import { shownPart } from "./shown-part";
import { SeasonGames } from "./season-games";

type SeasonGamesRead = Awaited<ReturnType<typeof loadSeasonGames>>;

async function loadComing(planned: SeasonGameList, underWay: SeasonGameList) {
  const [games, stillPlayed] = await Promise.all([
    loadSeasonGames(planned),
    loadSeasonGames(underWay),
  ]);
  if (games.kind !== "loaded") return games;
  if (stillPlayed.kind !== "loaded") return stillPlayed;
  return {
    ...games,
    data: { ...games.data, edges: [...stillPlayed.data.edges, ...games.data.edges] },
  };
}

function hasNone(read: SeasonGamesRead) {
  return read.kind === "loaded" && read.data.edges.length === 0;
}

interface GamesPartProps extends SeasonGamesOf {
  headingId: string;
}

export async function GamesPart({ headingId, ...season }: GamesPartProps) {
  const lists = seasonGameLists(season);
  const [coming, earlier] = await Promise.all([
    loadComing(lists.coming, lists.underWay),
    loadSeasonGames(lists.earlier),
  ]);
  if (hasNone(coming) && hasNone(earlier)) return <NothingYet missing="games.none" />;

  function gamesOf(
    read: SeasonGamesRead,
    list: SeasonGameList,
    missing: ComponentProps<typeof NothingYet>["missing"],
  ) {
    if (read.kind !== "loaded") {
      return <PageLoadError headingId={headingId} changesWith={shownPart(season)} />;
    }
    if (hasNone(read)) return <NothingYet missing={missing} />;
    return <SeasonGames list={list} firstPage={read.data} />;
  }

  return (
    <ComingAndEarlier
      first={hasNone(coming) ? "earlier" : "coming"}
      coming={gamesOf(coming, lists.coming, "games.noneComing")}
      earlier={gamesOf(earlier, lists.earlier, "games.noneEarlier")}
    />
  );
}

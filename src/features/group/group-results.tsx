"use client";

import { EndOfList } from "@/components/playground/end-of-list";
import type { GameCardFragment } from "@/features/game/game-card.generated";
import { GameCardGrid, gameCardId } from "@/features/game/game-card-grid";
import { readGroupGames } from "@/features/group/reads/read-group-games";
import { useNextPages, type Page } from "@/hooks/use-next-pages";
import type { GroupGameList } from "./group-game-lists";

interface GroupResultsProps {
  list: GroupGameList;
  firstPage: Page<{ node: GameCardFragment }>;
}

export function GroupResults({ list, firstPage }: GroupResultsProps) {
  const { edges, ...endOfList } = useNextPages(firstPage, (after) =>
    readGroupGames({ ...list, after }),
  );

  return (
    <>
      <GameCardGrid edges={edges} showFollowing={false} />

      <EndOfList {...endOfList} headingId={gameCardId(edges[edges.length - 1].node.id)} />
    </>
  );
}

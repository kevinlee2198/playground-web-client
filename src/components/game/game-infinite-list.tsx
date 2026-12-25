"use client";

import { readMyGames } from "@/app/api/read/my-games/read-my-games";
import { EndOfList } from "@/components/playground/end-of-list";
import type { GameListFragment } from "@/graphql/game-list.generated";
import type { GameFilterInput } from "@/graphql/inputs.generated";
import { useNextPages } from "@/hooks/use-next-pages";
import type { GameSortParams } from "@/lib/types/game";
import { useTranslations } from "next-intl";
import { GameCardGrid, gameCardId } from "./game-card-grid";

interface GameInfiniteListProps {
  initialEdges: GameListFragment["edges"];
  initialPageInfo: GameListFragment["pageInfo"];
  filters: GameFilterInput;
  sort: GameSortParams;
}

export function GameInfiniteList({
  initialEdges,
  initialPageInfo,
  filters,
  sort,
}: GameInfiniteListProps) {
  const t = useTranslations();
  const { edges, ...endOfList } = useNextPages(
    { edges: initialEdges, pageInfo: initialPageInfo },
    (after) => readMyGames({ input: filters, sort: [sort], after }),
  );

  return (
    <>
      <GameCardGrid edges={edges} showFollowing={false} />

      <EndOfList
        {...endOfList}
        headingId={gameCardId(edges[edges.length - 1].node.id)}
        closingText={t("game.endOfList")}
      />
    </>
  );
}

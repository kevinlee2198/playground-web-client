"use client";

import { readMyGames } from "@/features/find-games/reads/read-my-games";
import { EndOfList } from "@/components/playground/end-of-list";
import type { GameListFragment } from "@/features/game/game-list.generated";
import type { GameFilterInput } from "@/graphql/inputs.generated";
import { useNextPages } from "@/hooks/use-next-pages";
import type { GameSortParams } from "@/lib/types/game";
import { useTranslations } from "next-intl";
import { GameCardGrid, gameCardId } from "@/features/game/game-card-grid";

interface GameInfiniteListProps {
  firstPage: GameListFragment;
  filters: GameFilterInput;
  sort: GameSortParams;
}

export function GameInfiniteList({
  firstPage,
  filters,
  sort,
}: GameInfiniteListProps) {
  const t = useTranslations();
  const { edges, ...endOfList } = useNextPages(firstPage, (after) =>
    readMyGames({ input: filters, sort: [sort], after }),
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

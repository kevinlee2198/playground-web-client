"use client";

import { LoadMore } from "@/components/playground/load-more";
import type { GamesQueryVariables } from "@/features/find-games/reads/games.generated";
import { readDiscoverGames } from "@/features/find-games/reads/read-discover-games";
import { GameCardGrid, gameCardId } from "@/features/game/game-card-grid";
import type { GameListFragment } from "@/features/game/game-list.generated";
import { useNextPages } from "@/hooks/use-next-pages";

interface ComingGamesProps {
  firstPage: GameListFragment;
  search: GamesQueryVariables;
}

export function ComingGames({ firstPage, search }: ComingGamesProps) {
  const { edges, hasNextPage, isPending, failure, loadNextPage } = useNextPages(
    firstPage,
    (after) => readDiscoverGames({ ...search, after }),
  );

  return (
    <>
      <GameCardGrid edges={edges} showFollowing={false} showPlace={false} />
      {hasNextPage ? (
        <LoadMore
          headingId={gameCardId(edges[edges.length - 1].node.id)}
          onLoadMore={loadNextPage}
          isLoading={isPending}
          failure={failure}
          className="mt-6"
        />
      ) : null}
    </>
  );
}

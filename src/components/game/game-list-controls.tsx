"use client";

import { GameListFilters } from "@/components/game/game-list-filters";
import { gameListSearchOf } from "@/components/game/game-list-search";
import { GameListSort } from "@/components/game/game-list-sort";
import { useLastsLonger } from "@/hooks/use-lasts-longer";
import { useLatestParams } from "@/hooks/use-latest-params";
import type { ReactNode } from "react";

const SHOW_LOADING_AFTER_MS = 300;

export function GameListControls({ children }: { children: ReactNode }) {
  const { latestParams, changeParams, isOpening } = useLatestParams();
  const isSlow = useLastsLonger(isOpening, SHOW_LOADING_AFTER_MS);
  const { filters, statusChoice, myGamesFilter, sort } = gameListSearchOf(
    Object.fromEntries(latestParams),
  );

  return (
    <div className="mt-6 flex flex-col lg:flex-row gap-6">
      <aside className="lg:w-64 shrink-0">
        <GameListFilters
          currentFilters={filters}
          statusChoice={statusChoice}
          changeParams={changeParams}
        />
      </aside>

      <div className="flex-1">
        <GameListSort
          currentSort={sort}
          myGames={filters.myGames === true}
          myGamesFilter={myGamesFilter}
          changeParams={changeParams}
          isLoading={isSlow}
        />
        {children}
      </div>
    </div>
  );
}

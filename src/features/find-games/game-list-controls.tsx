"use client";

import { GameListFilters } from "@/features/find-games/game-list-filters";
import { gameListSearchOf } from "@/features/find-games/game-list-search";
import { GameListSort } from "@/features/find-games/game-list-sort";
import { ChosenContent } from "@/components/playground/choice-loading";
import { useLatestParams } from "@/hooks/use-latest-params";
import type { ReactNode } from "react";

export function GameListControls({ children }: { children: ReactNode }) {
  const { latestParams } = useLatestParams();
  const { filters, statusChoice, myGamesFilter, sort } = gameListSearchOf(
    Object.fromEntries(latestParams),
  );

  return (
    <div className="mt-6 flex flex-col lg:flex-row gap-6">
      <aside className="lg:w-64 shrink-0">
        <GameListFilters currentFilters={filters} statusChoice={statusChoice} />
      </aside>

      <div className="flex-1">
        <GameListSort
          currentSort={sort}
          myGames={filters.myGames === true}
          myGamesFilter={myGamesFilter}
        />
        <ChosenContent>{children}</ChosenContent>
      </div>
    </div>
  );
}

"use client";

import { LoadError } from "@/components/playground/load-error";
import { LoadingStatus } from "@/components/ui/loading-status";
import type { GameListFragment } from "@/graphql/game-list.generated";
import type { GameFilterInput } from "@/graphql/inputs.generated";
import { useGamePages } from "@/hooks/use-game-pages";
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
  const { edges, hasNextPage, isPending, hasError, loadNextPage, endOfListRef } =
    useGamePages({ initialEdges, initialPageInfo, filters, sort });

  return (
    <>
      <GameCardGrid edges={edges} showFollowing={false} />

      <div
        ref={endOfListRef}
        className="mt-8 flex min-h-10 flex-col items-center justify-center"
      >
        <LoadingStatus
          loading={isPending && !hasError}
          label={t("common.pending.loading")}
          size="lg"
        />
        {hasError && (
          <LoadError
            headingId={gameCardId(edges[edges.length - 1].node.id)}
            onRetry={loadNextPage}
            isLoading={isPending}
          />
        )}
        {!hasNextPage && edges.length > 0 && (
          <p className="text-sm text-muted-foreground">
            {t("game.endOfList")}
          </p>
        )}
      </div>
    </>
  );
}

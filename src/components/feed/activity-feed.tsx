"use client";

import { loadFeedGames } from "@/app/[locale]/feed/actions";
import { GameCard } from "@/components/game/game-card";
import { gameCardId } from "@/components/game/game-card-grid";
import { LoadError } from "@/components/playground/load-error";
import { LoadingStatus } from "@/components/ui/loading-status";
import { TypographyMuted } from "@/components/ui/typography";
import type { GameListFragment } from "@/graphql/game-list.generated";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";

interface ActivityFeedProps {
  initialEdges: GameListFragment["edges"];
  initialPageInfo: GameListFragment["pageInfo"];
}

export function ActivityFeed({
  initialEdges,
  initialPageInfo,
}: ActivityFeedProps) {
  const t = useTranslations();
  const [edges, setEdges] = useState(initialEdges);
  const [pageInfo, setPageInfo] = useState(initialPageInfo);
  const [isPending, startTransition] = useTransition();
  const loadMoreRef = useRef<HTMLDivElement>(null);
  const [hasError, setHasError] = useState(false);

  const nextCursor = pageInfo.hasNextPage ? pageInfo.endCursor : null;

  const loadNextPage = useCallback(async () => {
    if (!nextCursor) return;

    const result = await loadFeedGames(10, nextCursor).catch(() => null);
    if (!result) {
      setHasError(true);
      return;
    }
    setEdges((prev) => [...prev, ...result.edges]);
    setPageInfo(result.pageInfo);
    setHasError(false);
  }, [nextCursor]);

  useEffect(() => {
    if (!nextCursor || isPending || hasError || !loadMoreRef.current) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) startTransition(loadNextPage);
      },
      { rootMargin: "100px" },
    );
    observer.observe(loadMoreRef.current);

    return () => observer.disconnect();
  }, [nextCursor, isPending, hasError, loadNextPage]);

  return (
    <>
      <div className="space-y-4">
        {edges.map((edge) => (
          <div key={edge.node.id} id={gameCardId(edge.node.id)}>
            <GameCard
              game={edge.node}
              showFollowing
              viewerPlayed={edge.node.viewerFollowingUsers.nodes.length === 0}
            />
          </div>
        ))}
      </div>

      <div
        ref={loadMoreRef}
        className="mt-8 flex min-h-10 flex-col items-center justify-center"
      >
        <LoadingStatus
          loading={isPending}
          label={t("common.pending.loading")}
          size="lg"
        />
        {hasError && (
          <LoadError
            headingId={gameCardId(edges[edges.length - 1].node.id)}
            onRetry={loadNextPage}
          />
        )}
        {!pageInfo.hasNextPage && edges.length > 0 && (
          <TypographyMuted>{t("feed.endOfFeed")}</TypographyMuted>
        )}
      </div>
    </>
  );
}

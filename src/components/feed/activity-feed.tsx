"use client";

import { loadFeedGames } from "@/app/[locale]/feed/actions";
import { GameCard } from "@/components/game/game-card";
import { PullToRefresh } from "@/components/playground/pull-to-refresh";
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
  const [, startRefreshTransition] = useTransition();
  const observerRef = useRef<IntersectionObserver | null>(null);
  const loadMoreRef = useRef<HTMLDivElement>(null);
  const [hasError, setHasError] = useState(false);
  const isLoadingRef = useRef(false);

  const loadMore = useCallback(() => {
    if (
      !pageInfo.hasNextPage ||
      isLoadingRef.current ||
      !pageInfo.endCursor ||
      hasError
    )
      return;
    isLoadingRef.current = true;

    startTransition(async () => {
      try {
        const result = await loadFeedGames(10, pageInfo.endCursor!);
        if (result?.edges && result?.pageInfo) {
          setEdges((prev) => [...prev, ...result.edges]);
          setPageInfo(result.pageInfo);
        } else {
          setHasError(true);
        }
      } finally {
        isLoadingRef.current = false;
      }
    });
  }, [pageInfo, hasError]);

  const refresh = useCallback((): Promise<void> => {
    return new Promise((resolve) => {
      startRefreshTransition(async () => {
        try {
          const result = await loadFeedGames(10);
          if (result?.edges && result?.pageInfo) {
            setEdges(result.edges);
            setPageInfo(result.pageInfo);
            setHasError(false);
          } else {
            setHasError(true);
          }
        } finally {
          resolve();
        }
      });
    });
  }, []);

  useEffect(() => {
    observerRef.current = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          loadMore();
        }
      },
      { rootMargin: "100px" },
    );

    if (loadMoreRef.current) {
      observerRef.current.observe(loadMoreRef.current);
    }

    return () => observerRef.current?.disconnect();
  }, [loadMore]);

  return (
    <PullToRefresh onRefresh={refresh}>
      <div className="space-y-4">
        {edges.map((edge) => (
          <GameCard
            key={edge.node.id}
            game={edge.node}
            showFollowing
            viewerPlayed={edge.node.viewerFollowingUsers.nodes.length === 0}
          />
        ))}
      </div>

      <div
        ref={loadMoreRef}
        className="mt-8 flex h-10 items-center justify-center"
      >
        <LoadingStatus
          loading={isPending}
          label={t("common.pending.loading")}
          size="lg"
        />
        {!pageInfo.hasNextPage && edges.length > 0 && (
          <TypographyMuted>{t("feed.endOfFeed")}</TypographyMuted>
        )}
        {hasError && <TypographyMuted>{t("feed.error")}</TypographyMuted>}
      </div>
    </PullToRefresh>
  );
}

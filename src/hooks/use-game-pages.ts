import { loadMoreGames } from "@/app/[locale]/game/actions";
import type { GameListFragment } from "@/graphql/game-list.generated";
import type { GameFilterInput } from "@/graphql/inputs.generated";
import type { GameSortParams } from "@/lib/types/game";
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";

interface GamePagesParams {
  initialEdges: GameListFragment["edges"];
  initialPageInfo: GameListFragment["pageInfo"];
  filters: GameFilterInput;
  sort: GameSortParams;
}

interface GamePages {
  edges: GameListFragment["edges"];
  hasNextPage: boolean;
  isPending: boolean;
  hasError: boolean;
  loadNextPage: () => void;
  endOfListRef: RefObject<HTMLDivElement | null>;
}

interface ShownList {
  initialEdges: GameListFragment["edges"];
  edges: GameListFragment["edges"];
  pageInfo: GameListFragment["pageInfo"];
  request: symbol | null;
  hasError: boolean;
}

export function useGamePages({
  initialEdges,
  initialPageInfo,
  filters,
  sort,
}: GamePagesParams): GamePages {
  const firstPage: ShownList = {
    initialEdges,
    edges: initialEdges,
    pageInfo: initialPageInfo,
    request: null,
    hasError: false,
  };
  const [list, setList] = useState(firstPage);
  if (list.initialEdges !== initialEdges) setList(firstPage);

  const { edges, pageInfo, hasError } = list;
  const isPending = list.request !== null;
  const endOfListRef = useRef<HTMLDivElement>(null);

  const nextCursor = pageInfo.hasNextPage ? pageInfo.endCursor : null;

  const loadNextPage = useCallback(() => {
    if (!nextCursor) return;

    const request = Symbol();
    setList((shown) =>
      shown.initialEdges === initialEdges ? { ...shown, request } : shown,
    );

    void loadMoreGames(filters, sort, nextCursor)
      .catch(() => null)
      .then((result) =>
        setList((shown) => {
          if (shown.request !== request) return shown;
          if (!result) return { ...shown, request: null, hasError: true };
          return {
            ...shown,
            edges: [...shown.edges, ...result.edges],
            pageInfo: result.pageInfo,
            request: null,
            hasError: false,
          };
        }),
      );
  }, [nextCursor, initialEdges, filters, sort]);

  useEffect(() => {
    if (!nextCursor || isPending || hasError || !endOfListRef.current) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) loadNextPage();
      },
      { rootMargin: "100px" },
    );
    observer.observe(endOfListRef.current);

    return () => observer.disconnect();
  }, [nextCursor, isPending, hasError, loadNextPage]);

  return {
    edges,
    hasNextPage: pageInfo.hasNextPage,
    isPending,
    hasError,
    loadNextPage,
    endOfListRef,
  };
}

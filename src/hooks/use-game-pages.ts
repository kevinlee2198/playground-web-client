import { loadMoreGames } from "@/app/[locale]/game/actions";
import type { GameListFragment } from "@/graphql/game-list.generated";
import type { GameFilterInput } from "@/graphql/inputs.generated";
import type { GameSortParams } from "@/lib/types/game";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useTransition,
  type RefObject,
} from "react";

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
  loadNextPage: () => Promise<void>;
  endOfListRef: RefObject<HTMLDivElement | null>;
}

export function useGamePages({
  initialEdges,
  initialPageInfo,
  filters,
  sort,
}: GamePagesParams): GamePages {
  const [edges, setEdges] = useState(initialEdges);
  const [pageInfo, setPageInfo] = useState(initialPageInfo);
  const [hasError, setHasError] = useState(false);
  const [isPending, startTransition] = useTransition();
  const endOfListRef = useRef<HTMLDivElement>(null);

  const [prevInitialEdges, setPrevInitialEdges] = useState(initialEdges);
  if (prevInitialEdges !== initialEdges) {
    setPrevInitialEdges(initialEdges);
    setEdges(initialEdges);
    setPageInfo(initialPageInfo);
    setHasError(false);
  }

  const nextCursor = pageInfo.hasNextPage ? pageInfo.endCursor : null;

  const loadNextPage = useCallback(async () => {
    if (!nextCursor) return;

    const result = await loadMoreGames(filters, sort, nextCursor).catch(() => null);
    if (!result) {
      setHasError(true);
      return;
    }
    setEdges((prev) => [...prev, ...result.edges]);
    setPageInfo(result.pageInfo);
    setHasError(false);
  }, [nextCursor, filters, sort]);

  useEffect(() => {
    if (!nextCursor || isPending || hasError || !endOfListRef.current) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) startTransition(loadNextPage);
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

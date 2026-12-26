import type { ReadResult } from "@/lib/graphql/read-for";
import type { ForwardPageInfo } from "@/lib/graphql-connection";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { NextPages } from "./use-next-pages";

interface Page<TEdge> {
  edges: TEdge[];
  pageInfo: ForwardPageInfo;
}

interface PageRequest {
  after: string;
  isPending: boolean;
  failure: NextPages<unknown>["failure"];
}

export function withNextPage<TEdge extends { node: { id: string } }>(
  shown: Page<TEdge>,
  after: string,
  page: Page<TEdge>,
): Page<TEdge> {
  if (shown.pageInfo.endCursor !== after) return shown;
  const ids = new Set(shown.edges.map(({ node }) => node.id));
  return {
    edges: [...shown.edges, ...page.edges.filter(({ node }) => !ids.has(node.id))],
    pageInfo: page.pageInfo,
  };
}

export function useMoreOfLiveList(
  { hasNextPage, endCursor }: ForwardPageInfo,
  readPage: (after: string) => Promise<ReadResult<unknown>>,
): Omit<NextPages<unknown>, "edges"> {
  const [lastRequest, setLastRequest] = useState<PageRequest | null>(null);
  const endOfListRef = useRef<HTMLDivElement>(null);

  const nextCursor = hasNextPage ? endCursor : null;
  const request = lastRequest?.after === nextCursor ? lastRequest : null;
  const isPending = request?.isPending ?? false;
  const failure = request?.failure ?? null;

  function loadNextPage() {
    if (!nextCursor || isPending) return;

    const started: PageRequest = { after: nextCursor, isPending: true, failure };
    setLastRequest(started);

    void readPage(nextCursor).then((result) =>
      setLastRequest((last) => {
        if (last !== started) return last;
        if (result.kind === "loaded") return null;
        return {
          after: nextCursor,
          isPending: false,
          failure: result.kind === "signIn" ? "signIn" : "failed",
        };
      }),
    );
  }

  const onEndInView = useEffectEvent(loadNextPage);

  useEffect(() => {
    if (!nextCursor || isPending || failure || !endOfListRef.current) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) onEndInView();
      },
      { scrollMargin: "100px" },
    );
    observer.observe(endOfListRef.current);

    return () => observer.disconnect();
  }, [nextCursor, isPending, failure]);

  return { hasNextPage, isPending, failure, loadNextPage, endOfListRef };
}

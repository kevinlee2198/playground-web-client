import type { ReadResult } from "@/lib/graphql/read-for";
import type { ForwardPageInfo } from "@/lib/graphql-connection";
import { useEffect, useEffectEvent, useRef, useState, type RefObject } from "react";

export interface Page<TEdge> {
  edges: TEdge[];
  pageInfo: ForwardPageInfo;
}

export interface MorePages {
  hasNextPage: boolean;
  isPending: boolean;
  failure: "signIn" | "failed" | null;
  loadNextPage: () => void;
  endOfListRef: RefObject<HTMLDivElement | null>;
}

export interface NextPages<TEdge> extends MorePages {
  edges: TEdge[];
}

interface ShownList<TEdge> extends Page<TEdge> {
  firstEdges: TEdge[];
  request: symbol | null;
  failure: MorePages["failure"];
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

export function useNextPages<TEdge extends { node: { id: string } }>(
  firstPage: Page<TEdge>,
  readPage: (after: string) => Promise<ReadResult<Page<TEdge>>>,
): NextPages<TEdge> {
  const firstEdges = firstPage.edges;
  const newList: ShownList<TEdge> = {
    firstEdges,
    edges: firstEdges,
    pageInfo: firstPage.pageInfo,
    request: null,
    failure: null,
  };
  const [list, setList] = useState(newList);
  if (list.firstEdges !== firstEdges) setList(newList);

  const { edges, pageInfo, failure } = list;
  const isPending = list.request !== null;
  const endOfListRef = useRef<HTMLDivElement>(null);

  const nextCursor = pageInfo.hasNextPage ? pageInfo.endCursor : null;

  function loadNextPage() {
    if (!nextCursor) return;

    const request = Symbol();
    setList((shown) => (shown.firstEdges === firstEdges ? { ...shown, request } : shown));

    void readPage(nextCursor).then((result) =>
      setList((shown) => {
        if (shown.request !== request) return shown;
        if (result.kind !== "loaded") {
          return {
            ...shown,
            request: null,
            failure: result.kind === "signIn" ? "signIn" : "failed",
          };
        }
        return {
          ...shown,
          ...withNextPage(shown, nextCursor, result.data),
          request: null,
          failure: null,
        };
      }),
    );
  }

  const onEndInView = useEffectEvent(loadNextPage);

  useEffect(() => {
    if (!nextCursor || isPending || failure || !endOfListRef.current) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.at(-1)?.isIntersecting) onEndInView();
      },
      { rootMargin: "100px", scrollMargin: "100px" },
    );
    observer.observe(endOfListRef.current);

    return () => observer.disconnect();
  }, [nextCursor, isPending, failure]);

  return {
    edges,
    hasNextPage: pageInfo.hasNextPage,
    isPending,
    failure,
    loadNextPage,
    endOfListRef,
  };
}

interface PageInfo {
  hasPreviousPage: boolean;
  hasNextPage: boolean;
  startCursor: string | null;
  endCursor: string | null;
}

type ForwardPageInfo = Pick<PageInfo, "hasNextPage" | "endCursor">;

interface Edge<T> {
  cursor: string;
  node: T;
}

export type { Edge, ForwardPageInfo, PageInfo };

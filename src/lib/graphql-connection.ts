interface ForwardPageInfo {
  hasNextPage: boolean;
  endCursor: string | null;
}

interface Edge<T> {
  cursor: string;
  node: T;
}

export type { Edge, ForwardPageInfo };

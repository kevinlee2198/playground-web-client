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

interface Connection<T> {
  edges: Edge<T>[];
  pageInfo: PageInfo;
  totalCount?: number;
}

interface ConvertingFunction<T, U> {
  (input: U): T;
}
function convertEdges<T, U>(
  edges: Edge<U>[],
  convertingFunction: ConvertingFunction<T, U>
): Edge<T>[] {
  return edges.map((edge) => {
    const convertedNode = convertingFunction(edge.node);
    return {
      cursor: edge.cursor,
      node: convertedNode,
    };
  });
}

const edgesField = "edges";

const cursorField = "cursor";

const nodeField = "node";

const pageInfoField = "pageInfo";

const hasPreviousPageField = "hasPreviousPage";

const hasNextPageField = "hasNextPage";

const startCursorField = "startCursor";

const endCursorField = "endCursor";

export type { Connection, Edge, ForwardPageInfo, PageInfo };

export {
  convertEdges,
  cursorField,
  edgesField,
  endCursorField,
  hasNextPageField,
  hasPreviousPageField,
  nodeField,
  pageInfoField,
  startCursorField,
};

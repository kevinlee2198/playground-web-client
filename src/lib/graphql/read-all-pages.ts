import type { ForwardPageInfo } from "@/lib/graphql-connection";
import type { ReadResult } from "./read-for";

interface Page<TNode> {
  edges: { node: TNode }[];
  pageInfo: ForwardPageInfo;
}

export async function readAllPages<TNode>(
  readPage: (after: string | null) => Promise<ReadResult<Page<TNode>>>,
): Promise<ReadResult<TNode[]>> {
  const nodes: TNode[] = [];
  let after: string | null = null;
  do {
    const read = await readPage(after);
    if (read.kind !== "loaded") return read;
    const { edges, pageInfo } = read.data;
    nodes.push(...edges.map(({ node }) => node));
    after = pageInfo.hasNextPage ? pageInfo.endCursor : null;
  } while (after);
  return { kind: "loaded", data: nodes };
}

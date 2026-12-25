import type { GameMediaFragment } from "@/graphql/game-media.generated";
import type { Edge, ForwardPageInfo } from "@/lib/graphql-connection";

export interface MediaPages {
  edges: Edge<GameMediaFragment>[];
  pageInfo: ForwardPageInfo;
}

export function followPage(shown: MediaPages, page: MediaPages): MediaPages {
  const lastId = page.edges.at(-1)?.node.id;
  const lastShownIndex = shown.edges.findIndex(({ node }) => node.id === lastId);
  if (!page.pageInfo.hasNextPage || lastShownIndex === -1) return page;

  const pageIds = new Set(page.edges.map(({ node }) => node.id));
  const loadedLater = shown.edges
    .slice(lastShownIndex + 1)
    .filter(({ node }) => !pageIds.has(node.id));
  if (loadedLater.length === 0) return page;

  return { edges: [...page.edges, ...loadedLater], pageInfo: shown.pageInfo };
}

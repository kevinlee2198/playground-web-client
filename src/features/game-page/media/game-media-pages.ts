import type { GameMediaFragment } from "@/features/game-page/media/game-media.generated";
import type { Edge, ForwardPageInfo } from "@/lib/graphql-connection";

export interface MediaPages {
  edges: Edge<GameMediaFragment>[];
  pageInfo: ForwardPageInfo;
}

export function followPage(shown: MediaPages, page: MediaPages): MediaPages {
  const lastId = page.edges.at(-1)?.node.id;
  const endOfPage = shown.edges.findIndex(({ node }) => node.id === lastId);
  if (!page.pageInfo.hasNextPage || endOfPage === -1) return page;

  const loadedLater = shown.edges.slice(endOfPage + 1);
  if (loadedLater.length === 0) return page;

  return { edges: [...page.edges, ...loadedLater], pageInfo: shown.pageInfo };
}

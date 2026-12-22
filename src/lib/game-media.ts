import type { GameMediaFragment } from "@/graphql/game-media.generated";
import type { Edge } from "@/lib/graphql-connection";
import type { GameMediaNode } from "@/lib/types/game-media";

export function normalizeGameMedia(raw: GameMediaFragment): GameMediaNode {
  if (raw.__typename === "VideoMedia") {
    const { videoEmbedUrl, ...rest } = raw;
    return { ...rest, embedUrl: videoEmbedUrl };
  }
  if (raw.__typename === "LivestreamMedia") {
    const { livestreamEmbedUrl, ...rest } = raw;
    return { ...rest, embedUrl: livestreamEmbedUrl };
  }
  return raw;
}

export function normalizeGameMediaEdges(
  edges: Edge<GameMediaFragment>[],
): Edge<GameMediaNode>[] {
  return edges.map(({ cursor, node }) => ({
    cursor,
    node: normalizeGameMedia(node),
  }));
}

"use client";

import { readFeedGames } from "@/app/api/read/feed-games/read-feed-games";
import { GameCard } from "@/components/game/game-card";
import { gameCardId } from "@/components/game/game-card-grid";
import { EndOfList } from "@/components/playground/end-of-list";
import type { GameListFragment } from "@/graphql/game-list.generated";
import { useNextPages } from "@/hooks/use-next-pages";
import { useTranslations } from "next-intl";

interface ActivityFeedProps {
  initialEdges: GameListFragment["edges"];
  initialPageInfo: GameListFragment["pageInfo"];
}

export function ActivityFeed({
  initialEdges,
  initialPageInfo,
}: ActivityFeedProps) {
  const t = useTranslations();
  const { edges, ...endOfList } = useNextPages(
    { edges: initialEdges, pageInfo: initialPageInfo },
    (after) => readFeedGames({ first: 10, after }),
  );

  return (
    <>
      <div className="space-y-4">
        {edges.map((edge) => (
          <div key={edge.node.id} id={gameCardId(edge.node.id)}>
            <GameCard
              game={edge.node}
              showFollowing
              viewerPlayed={edge.node.viewerFollowingUsers.nodes.length === 0}
            />
          </div>
        ))}
      </div>

      <EndOfList
        {...endOfList}
        headingId={gameCardId(edges[edges.length - 1].node.id)}
        closingText={t("feed.endOfFeed")}
      />
    </>
  );
}

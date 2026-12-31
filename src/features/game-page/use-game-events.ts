"use client";

import { usePageSubject } from "@/components/auth/page-person";
import type { GameDetailFragment } from "@/features/game/game-detail.generated";
import type { GameLink } from "@/features/game/game-link";
import { useRouter } from "@/i18n/navigation";
import { type LiveState, subscribeLive } from "@/lib/graphql/subscribe-live";
import { getGraphQLWsClient } from "@/lib/graphql/ws-client";
import type { GameStatsFragment } from "@/features/stats/game-stats.generated";
import { useEffect, useEffectEvent, useState } from "react";
import { GameEventsDocument, type GameEventsSubscription } from "./game-events.generated";

interface GameEventHandlers {
  onGame: (game: GameDetailFragment) => void;
  onStats: (stats: GameStatsFragment) => void;
}

export function useGameEvents(
  { id: gameId, shareToken: token }: GameLink,
  { onGame, onStats }: GameEventHandlers,
): LiveState {
  const person = usePageSubject();
  const router = useRouter();
  const [liveState, setLiveState] = useState<LiveState>({ status: "connecting" });

  const receive = useEffectEvent((event: GameEventsSubscription["gameEvents"]) => {
    switch (event.__typename) {
      case "GameSubscriptionStartedEvent": {
        const { stats, ...game } = event.game;
        onGame(game);
        if (stats) onStats(stats);
        return;
      }
      case "GameChangedEvent":
        return onGame(event.game);
      case "GameStatsChangedEvent":
        return onStats(event.stats);
    }
  });

  const onState = useEffectEvent((state: LiveState) => {
    setLiveState(state);
    if (state.status === "stopped" && state.reason === "refused") router.refresh();
  });

  useEffect(
    () =>
      subscribeLive(
        getGraphQLWsClient(person),
        GameEventsDocument,
        { gameId, token },
        {
          next: ({ data }) => {
            if (data) receive(data.gameEvents);
          },
          onState: (state) => onState(state),
        },
      ),
    [gameId, token, person],
  );

  return liveState;
}

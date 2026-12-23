"use client";

import type { GameCatchUp } from "@/app/api/games/[id]/live/route";
import { getAccessToken } from "@/components/auth/actions";
import {
  type CatchUps,
  type CatchUpState,
  createCatchUps,
} from "@/components/game/live/game-catch-up";
import type { GameDetailFragment } from "@/components/game/live/game-detail-client.generated";
import type { GameLiveFragment } from "@/graphql/game.generated";
import { type LiveState, subscribeLive } from "@/lib/graphql/subscribe-live";
import { getGraphQLWsClient } from "@/lib/graphql/ws-client";
import type { StatsRows } from "@/lib/stats/categories";
import { isUserStatsRow } from "@/lib/types/stats/base";
import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import {
  GameEventsDocument,
  type GameEventsSubscription,
} from "./game-events.generated";

const SNAPSHOT_INTERVAL_MS = 300;

interface GameSubscriptionHandlers {
  onGame: (game: GameLiveFragment) => boolean;
  onBasketballStats: (rows: StatsRows<"BASKETBALL">) => void;
  onCatchUp: (catchUp: GameCatchUp) => boolean;
}

interface GameSubscription {
  state: LiveState;
  requestCatchUp: () => void;
}

function pageState(subscription: LiveState, catchUp: CatchUpState): LiveState {
  if (subscription.status === "stopped") return subscription;
  if (catchUp === "gone") return { status: "stopped", reason: "other" };
  if (catchUp === "signedOut") return { status: "stopped", reason: "signIn" };
  return catchUp === "failing" ? { status: "retrying" } : subscription;
}

function newerOf<TGame extends GameLiveFragment>(held: TGame | null, game: TGame): TGame {
  return held && held.revision > game.revision ? held : game;
}

export function useGameSubscription(
  gameId: string,
  handlers: GameSubscriptionHandlers,
): GameSubscription {
  const [subscriptionState, setSubscriptionState] = useState<LiveState>({ status: "connecting" });
  const [catchUpState, setCatchUpState] = useState<CatchUpState>("current");
  const catchUpsRef = useRef<CatchUps>(null);
  const onGame = useEffectEvent(handlers.onGame);
  const onBasketballStats = useEffectEvent(handlers.onBasketballStats);
  const onCatchUp = useEffectEvent(handlers.onCatchUp);

  useEffect(() => {
    const catchUps = createCatchUps(gameId, {
      onCaughtUp: (catchUp) => onCatchUp(catchUp),
      onState(state) {
        if (state === "gone" || state === "signedOut") leave();
        setCatchUpState(state);
      },
    });
    catchUpsRef.current = catchUps;
    let wholeGame: GameDetailFragment | null = null;
    let liveGame: GameLiveFragment | null = null;
    let flushTimer: ReturnType<typeof setTimeout> | undefined;

    function flush() {
      clearTimeout(flushTimer);
      flushTimer = undefined;
      if (document.hidden) return;
      if (wholeGame && !onGame(wholeGame)) catchUps.request();
      if (liveGame) onGame(liveGame);
      wholeGame = null;
      liveGame = null;
    }

    function flushSoon() {
      flushTimer ??= setTimeout(flush, SNAPSHOT_INTERVAL_MS);
    }

    function receive(event: GameEventsSubscription["gameEvents"] | undefined) {
      if (!event?.__typename) return catchUps.request();
      switch (event.__typename) {
        case "GameSubscriptionStartedEvent":
          return catchUps.requestAfterStart();
        case "BasketballStatsSavedEvent":
          if (!event.basketballStats) break;
          return onBasketballStats(
            event.basketballStats.filter((row) => row !== null).filter(isUserStatsRow),
          );
        case "GameUpdatedEvent":
          if (!event.game) break;
          wholeGame = newerOf(wholeGame, event.game);
          return flushSoon();
        default:
          if (!event.game) break;
          liveGame = newerOf(liveGame, event.game);
          return flushSoon();
      }
      catchUps.request();
    }

    document.addEventListener("visibilitychange", flush);
    const unsubscribe = subscribeLive(
      getGraphQLWsClient(getAccessToken),
      GameEventsDocument,
      { gameId },
      { next: ({ data }) => receive(data?.gameEvents), onState: setSubscriptionState },
    );

    function leave() {
      unsubscribe();
      catchUps.stop();
      clearTimeout(flushTimer);
      document.removeEventListener("visibilitychange", flush);
    }

    return () => {
      leave();
      setCatchUpState("current");
    };
  }, [gameId]);

  const requestCatchUp = useCallback(() => catchUpsRef.current?.request(), []);

  return { state: pageState(subscriptionState, catchUpState), requestCatchUp };
}

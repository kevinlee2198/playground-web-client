"use client";

import type { GameCatchUp } from "@/app/api/games/[id]/live/route";
import { usePageSubject } from "@/components/auth/page-person";
import {
  type CatchUps,
  type CatchUpState,
  createCatchUps,
} from "@/components/game/live/game-catch-up";
import type { GameDetailFragment } from "@/components/game/live/game-detail-client.generated";
import { rosterUserIds } from "@/components/game/score/participant-utils";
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
  onCatchUpStart: () => (catchUp: GameCatchUp) => boolean;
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

function addsPlayer(before: GameLiveFragment, after: GameLiveFragment): boolean {
  if (!before.participants || !after.participants) return false;
  const known = rosterUserIds(before.participants);
  return [...rosterUserIds(after.participants)].some((userId) => !known.has(userId));
}

export function useGameSubscription(
  gameId: string,
  handlers: GameSubscriptionHandlers,
): GameSubscription {
  const person = usePageSubject();
  const [subscriptionState, setSubscriptionState] = useState<LiveState>({ status: "connecting" });
  const [catchUpState, setCatchUpState] = useState<CatchUpState>("current");
  const catchUpsRef = useRef<CatchUps>(null);
  const onGame = useEffectEvent(handlers.onGame);
  const onBasketballStats = useEffectEvent(handlers.onBasketballStats);
  const onCatchUpStart = useEffectEvent(handlers.onCatchUpStart);

  useEffect(() => {
    const catchUps = createCatchUps(gameId, {
      onReadStart: () => onCatchUpStart(),
      onState(state) {
        if (state === "gone" || state === "signedOut") leave();
        setCatchUpState(state);
      },
    });
    catchUpsRef.current = catchUps;
    let wholeGame: GameDetailFragment | null = null;
    let liveGame: GameLiveFragment | null = null;
    let newestGame: GameLiveFragment | null = null;
    let isPlayerAdded = false;
    let flushTimer: ReturnType<typeof setTimeout> | undefined;

    function flush() {
      clearTimeout(flushTimer);
      flushTimer = undefined;
      if (document.hidden) return;
      const isUpdateTooLate = wholeGame !== null && !onGame(wholeGame);
      if (liveGame) onGame(liveGame);
      if (isUpdateTooLate || isPlayerAdded) catchUps.request();
      wholeGame = null;
      liveGame = null;
      newestGame = null;
      isPlayerAdded = false;
    }

    function flushSoon(game: GameLiveFragment) {
      const before = newestGame;
      newestGame = newerOf(before, game);
      const dropped = newestGame === game ? before : game;
      if (dropped && addsPlayer(dropped, newestGame)) isPlayerAdded = true;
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
          return flushSoon(event.game);
        default:
          if (!event.game) break;
          liveGame = newerOf(liveGame, event.game);
          return flushSoon(event.game);
      }
      catchUps.request();
    }

    document.addEventListener("visibilitychange", flush);
    const unsubscribe = subscribeLive(
      getGraphQLWsClient(person),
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
  }, [gameId, person]);

  const requestCatchUp = useCallback(() => catchUpsRef.current?.request(), []);

  return { state: pageState(subscriptionState, catchUpState), requestCatchUp };
}

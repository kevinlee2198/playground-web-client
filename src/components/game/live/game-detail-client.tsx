"use client";

import { GameStats, type GameStatsRows } from "@/components/game/game-stats";
import { GameDetailActions } from "@/components/game/game-detail-actions";
import { GameMediaSection } from "@/components/game/game-media-section";
import { GameParticipants } from "@/components/game/game-participants";
import { InvitationActionCard } from "@/components/game/invitation-action-card";
import { getParticipantName } from "@/components/game/score/participant-utils";
import { useGameSubscription } from "@/hooks/use-game-subscription";
import { isUserRef } from "@/lib/types/game";
import {
  getSportParticipationType,
  isKnownSport,
  getFormatFromMetadata,
  ParticipationType,
} from "@/lib/constants";
import type { Edge, ForwardPageInfo } from "@/lib/graphql-connection";
import type { GameMediaNode } from "@/lib/types/game-media";
import { WifiOff } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useReducer,
  useRef,
} from "react";
import type { GameDetailFragment } from "./game-detail-client.generated";
import {
  createInitialState,
  gameLiveReducer,
  type LiveGameState,
} from "./game-live-reducer";

const GameLiveContext = createContext<LiveGameState | null>(null);

export function useGameLiveContext(): LiveGameState | null {
  return useContext(GameLiveContext);
}

interface GameDetailClientProps {
  game: GameDetailFragment;
  initialMedia: Edge<GameMediaNode>[];
  initialMediaPageInfo: ForwardPageInfo;
  initialStats: GameStatsRows;
  currentUserId: string | null;
  children: ReactNode;
}

export function GameDetailClient({
  game,
  initialMedia,
  initialMediaPageInfo,
  initialStats,
  currentUserId,
  children,
}: GameDetailClientProps) {
  const { basketballStats: initialBasketballStats = [] } = initialStats;
  const t = useTranslations();
  const [state, dispatch] = useReducer(
    gameLiveReducer,
    null,
    () => createInitialState(game, initialBasketballStats),
  );

  const prevGameRef = useRef(game);
  useEffect(() => {
    if (prevGameRef.current !== game) {
      prevGameRef.current = game;
      dispatch({ type: "SYNC_FROM_SERVER", game, basketballStats: initialBasketballStats });
    }
  }, [game, initialBasketballStats]);

  const prevStateRef = useRef(state);
  const announcerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const prev = prevStateRef.current;
    prevStateRef.current = state;

    if (prev === state) return;

    let message = "";

    if (prev.game.gameStatus !== state.game.gameStatus) {
      if (state.game.gameStatus === "FINALIZED") {
        message = t("game.live.resultsFinalized");
      } else if (prev.game.gameStatus === "FINALIZED") {
        message = t("game.live.resultsUnfinalized");
      } else if (state.game.gameStatus === "IN_PROGRESS") {
        message = t("game.live.gameStarted");
      } else if (state.game.gameStatus === "COMPLETE") {
        message = t("game.live.gameEnded");
      } else if (state.game.gameStatus === "CANCELLED") {
        message = t("game.live.gameCancelled");
      }
    } else if (
      prev.game.participants.edges.length !==
      state.game.participants.edges.length
    ) {
      const prevIds = new Set(
        prev.game.participants.edges.map((e) => e.node.id),
      );
      const newParticipant = state.game.participants.edges.find(
        (e) => !prevIds.has(e.node.id),
      );
      if (newParticipant) {
        const name = getParticipantName(newParticipant.node, t);
        message = t("game.live.participantAdded", { name });
      } else {
        message = t("game.live.participantRemoved");
      }
    } else {
      const namedSideIds = new Set(
        prev.game.participants.edges
          .filter(
            (e) =>
              e.node.__typename === "IndividualParticipant" &&
              e.node.participant !== null,
          )
          .map((e) => e.node.id),
      );
      const sideVacated = state.game.participants.edges.some(
        (e) =>
          e.node.__typename === "IndividualParticipant" &&
          e.node.participant === null &&
          namedSideIds.has(e.node.id),
      );
      if (sideVacated) {
        message = t("game.live.participantRemoved");
      }
    }

    if (message && announcerRef.current) {
      announcerRef.current.textContent = message;
      const timeout = setTimeout(() => {
        if (announcerRef.current) announcerRef.current.textContent = "";
      }, 5000);
      return () => clearTimeout(timeout);
    }
  }, [state, t]);

  useGameSubscription({
    gameId: game.id,
    enabled: true,
    onEvent: (event) => dispatch({ type: "GAME_EVENT", event }),
    onConnectionLost: () => dispatch({ type: "CONNECTION_LOST" }),
    onReconnect: () => dispatch({ type: "RECONNECTED" }),
  });

  const isParticipant =
    currentUserId != null &&
    state.game.participants.edges.some((edge) => {
      const node = edge.node;
      if (node.__typename === "TeamInstance") {
        return node.roster.some((u) => isUserRef(u) && u.id === currentUserId);
      }
      if (node.__typename === "IndividualParticipant") {
        return (
          isUserRef(node.participant) &&
          node.participant.id === currentUserId
        );
      }
      return false;
    });

  const canContribute = state.game.viewerCan.addMedia;

  const sportFormat = getFormatFromMetadata(state.game.metadata);
  const isTeamBased = isKnownSport(state.game.sportType)
    ? getSportParticipationType(state.game.sportType, sportFormat) ===
      ParticipationType.TEAM
    : null;

  return (
    <GameLiveContext.Provider value={state}>
      {!state.isConnected && (
        <div
          role="alert"
          className="mb-4 flex items-center gap-2 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-700 dark:text-amber-400"
        >
          <WifiOff className="size-4 shrink-0" />
          <span>{t("game.live.connectionLost")}</span>
        </div>
      )}

      {children}

      {state.game.viewerInvitation && (
        <InvitationActionCard
          invitation={state.game.viewerInvitation}
          isParticipant={isParticipant}
          isTeamBased={isTeamBased}
        />
      )}

      <GameDetailActions game={state.game} />

      <section className="mt-8">
        {currentUserId != null && (
          <GameParticipants game={state.game} currentUserId={currentUserId} />
        )}
      </section>

      <section className="mt-8">
        <GameMediaSection
          gameId={state.game.id}
          initialMedia={initialMedia}
          initialPageInfo={initialMediaPageInfo}
          canContribute={canContribute}
          currentUserId={currentUserId}
          canModerateMedia={state.game.viewerCan.moderateMedia}
          gameVisibility={state.game.visibility}
        />
      </section>

      <section className="mt-8">
        <GameStats
          {...initialStats}
          game={state.game}
          basketballStats={state.basketballStats}
          currentUserId={currentUserId}
        />
      </section>

      <div ref={announcerRef} className="sr-only" aria-live="polite" aria-atomic={true} />
    </GameLiveContext.Provider>
  );
}

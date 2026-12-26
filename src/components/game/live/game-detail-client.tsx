"use client";

import { GameStats } from "@/components/game/game-stats";
import { GameDetailActions } from "@/components/game/game-detail-actions";
import { GameMediaSection } from "@/components/game/game-media-section";
import { GameParticipants } from "@/components/game/game-participants";
import { InvitationActionCard } from "@/components/game/invitation-action-card";
import { getParticipantName, rosterUserIds } from "@/components/game/score/participant-utils";
import { createStatsStore, type StatsStoreSnapshot } from "@/components/game/stats-grid/stats-store";
import { StatsStoreProvider } from "@/components/game/stats-grid/use-stats-store";
import { NotLive } from "@/components/playground/not-live";
import type { GameLiveFragment } from "@/graphql/game.generated";
import { useGameSubscription } from "@/hooks/use-game-subscription";
import {
  getSportParticipationType,
  isKnownSport,
  getFormatFromMetadata,
  ParticipationType,
} from "@/lib/constants";
import type { Edge, ForwardPageInfo } from "@/lib/graphql-connection";
import type { GameStatsSnapshot, StatCategoryKey } from "@/lib/stats/categories";
import { statsSnapshotOf } from "@/lib/stats/stats-snapshot";
import type { GameMediaFragment } from "@/graphql/game-media.generated";
import { useTranslations } from "next-intl";
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useReducer,
  useRef,
  useState,
} from "react";
import type { GameDetailFragment } from "./game-detail-client.generated";
import { gameLiveReducer, type LiveGameState } from "./game-live-reducer";

const GameLiveContext = createContext<LiveGameState | null>(null);

export function useGameLiveContext(): LiveGameState | null {
  return useContext(GameLiveContext);
}

function statsSnapshot(
  { revision, participants }: GameLiveFragment,
  stats: GameStatsSnapshot,
): StatsStoreSnapshot {
  return {
    revision,
    rosterUserIds: participants ? rosterUserIds(participants) : null,
    stats,
  };
}

interface GameDetailClientProps {
  game: GameDetailFragment;
  initialMedia: Edge<GameMediaFragment>[];
  initialMediaPageInfo: ForwardPageInfo;
  initialStats: GameStatsSnapshot;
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
  const t = useTranslations();
  const [state, dispatch] = useReducer(gameLiveReducer, { game });
  const [statsStore] = useState(() => createStatsStore(statsSnapshot(game, initialStats)));

  const { state: liveState, requestCatchUp } = useGameSubscription(game.id, {
    onGame: (liveGame) => {
      dispatch({ type: "GAME_EVENT", game: liveGame });
      const { isApplied, hasNewPlayers } = statsStore.applySnapshot(statsSnapshot(liveGame, {}));
      if (hasNewPlayers) requestCatchUp();
      return isApplied;
    },
    onStats: (stats) => {
      const changed = statsSnapshotOf(game.sportType, stats);
      for (const category of Object.keys(changed) as StatCategoryKey[]) {
        const rows = changed[category];
        if (rows) statsStore.applySaved(category, { rows });
      }
    },
    onCatchUpStart: () => {
      const applyToStore = statsStore.startCatchUp();
      return ({ game: nextGame, stats }) => {
        dispatch({ type: "SYNC_FROM_SERVER", game: nextGame });
        return applyToStore(statsSnapshot(nextGame, stats)).isApplied;
      };
    },
  });

  const prevGameRef = useRef(game);
  useEffect(() => {
    if (prevGameRef.current !== game) {
      prevGameRef.current = game;
      dispatch({ type: "SYNC_FROM_SERVER", game });
      const { isApplied } = statsStore.applySnapshot(statsSnapshot(game, initialStats));
      if (!isApplied) requestCatchUp();
    }
  }, [game, initialStats, statsStore, requestCatchUp]);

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

  const isParticipant =
    currentUserId != null && rosterUserIds(state.game.participants).has(currentUserId);

  const canContribute = state.game.canAddMedia;

  const sportFormat = getFormatFromMetadata(state.game.metadata);
  const isTeamBased = isKnownSport(state.game.sportType)
    ? getSportParticipationType(state.game.sportType, sportFormat) ===
      ParticipationType.TEAM
    : null;

  return (
    <GameLiveContext.Provider value={state}>
      <NotLive state={liveState} isSignedIn={currentUserId !== null} />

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
          canModerateMedia={state.game.canModerateMedia}
          gameVisibility={state.game.visibility}
        />
      </section>

      <StatsStoreProvider value={statsStore}>
        <GameStats game={state.game} currentUserId={currentUserId} />
      </StatsStoreProvider>

      <div ref={announcerRef} className="sr-only" aria-live="polite" aria-atomic={true} />
    </GameLiveContext.Provider>
  );
}

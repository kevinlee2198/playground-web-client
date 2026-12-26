"use client";

import { GameStats } from "@/components/game/game-stats";
import { GameDetailActions } from "@/components/game/game-detail-actions";
import { GameDetailHero } from "@/components/game/game-detail-hero";
import { GameMediaSection } from "@/components/game/game-media-section";
import { GameParticipants } from "@/components/game/game-participants";
import { InvitationActionCard } from "@/components/game/invitation-action-card";
import { getParticipantName, rosterUserIds } from "@/components/game/score/participant-utils";
import { createStatsStore } from "@/components/game/stats-grid/stats-store";
import { StatEntryProvider, useNewStatEntry } from "@/components/game/stats-grid/use-stat-entry";
import { StatsStoreProvider } from "@/components/game/stats-grid/use-stats-store";
import { NotLive } from "@/components/playground/not-live";
import { useGameEvents } from "@/hooks/use-game-events";
import {
  getSportParticipationType,
  isKnownSport,
  getFormatFromMetadata,
  ParticipationType,
} from "@/lib/constants";
import type { Edge, ForwardPageInfo } from "@/lib/graphql-connection";
import type { GameStatsSnapshot } from "@/lib/stats/categories";
import type { GameMediaFragment } from "@/graphql/game-media.generated";
import { useTranslations } from "next-intl";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { GameDetailFragment } from "./game-detail-client.generated";

interface GameDetailClientProps {
  game: GameDetailFragment;
  initialMedia: Edge<GameMediaFragment>[];
  initialMediaPageInfo: ForwardPageInfo;
  initialStats: GameStatsSnapshot | null;
  currentUserId: string | null;
}

export function GameDetailClient({
  game: pageGame,
  initialMedia,
  initialMediaPageInfo,
  initialStats,
  currentUserId,
}: GameDetailClientProps) {
  const t = useTranslations();
  const [game, setGame] = useState(pageGame);
  const [statsStore] = useState(() => createStatsStore(initialStats));
  const statEntry = useNewStatEntry(statsStore, game, currentUserId);

  function swapGame(next: GameDetailFragment) {
    setGame((held) => (next.revision < held.revision ? held : next));
  }

  const liveState = useGameEvents(pageGame.id, { onGame: swapGame, onStats: statsStore.swap });

  const prevPageGameRef = useRef(pageGame);
  useLayoutEffect(() => {
    if (prevPageGameRef.current !== pageGame) {
      prevPageGameRef.current = pageGame;
      swapGame(pageGame);
      if (initialStats) statsStore.fill(initialStats);
    }
  }, [pageGame, initialStats, statsStore]);

  const prevGameRef = useRef(game);
  const announcerRef = useRef<HTMLDivElement>(null);
  const clearAnnouncerRef = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    const prev = prevGameRef.current;
    prevGameRef.current = game;

    if (prev === game) return;

    let message = "";

    if (prev.gameStatus !== game.gameStatus) {
      if (game.gameStatus === "FINALIZED") {
        message = t("game.live.resultsFinalized");
      } else if (prev.gameStatus === "FINALIZED") {
        message = t("game.live.resultsUnfinalized");
      } else if (game.gameStatus === "IN_PROGRESS") {
        message = t("game.live.gameStarted");
      } else if (game.gameStatus === "COMPLETE") {
        message = t("game.live.gameEnded");
      } else if (game.gameStatus === "CANCELLED") {
        message = t("game.live.gameCancelled");
      }
    } else if (
      prev.participants.edges.length !==
      game.participants.edges.length
    ) {
      const prevIds = new Set(
        prev.participants.edges.map((e) => e.node.id),
      );
      const newParticipant = game.participants.edges.find(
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
        prev.participants.edges
          .filter(
            (e) =>
              e.node.__typename === "IndividualParticipant" &&
              e.node.participant !== null,
          )
          .map((e) => e.node.id),
      );
      const sideVacated = game.participants.edges.some(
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
      clearTimeout(clearAnnouncerRef.current);
      clearAnnouncerRef.current = setTimeout(() => {
        if (announcerRef.current) announcerRef.current.textContent = "";
      }, 5000);
    }
  }, [game, t]);

  const isParticipant =
    currentUserId != null && rosterUserIds(game.participants).has(currentUserId);

  const canContribute = game.canAddMedia;

  const sportFormat = getFormatFromMetadata(game.metadata);
  const isTeamBased = isKnownSport(game.sportType)
    ? getSportParticipationType(game.sportType, sportFormat) ===
      ParticipationType.TEAM
    : null;

  return (
    <>
      <NotLive state={liveState} isSignedIn={currentUserId !== null} />

      <GameDetailHero game={game} />

      {game.viewerInvitation && (
        <InvitationActionCard
          invitation={game.viewerInvitation}
          isParticipant={isParticipant}
          isTeamBased={isTeamBased}
        />
      )}

      <GameDetailActions game={game} />

      <section className="mt-8">
        {currentUserId != null && (
          <GameParticipants game={game} currentUserId={currentUserId} />
        )}
      </section>

      <section className="mt-8">
        <GameMediaSection
          gameId={game.id}
          initialMedia={initialMedia}
          initialPageInfo={initialMediaPageInfo}
          canContribute={canContribute}
          currentUserId={currentUserId}
          canModerateMedia={game.canModerateMedia}
          gameVisibility={game.visibility}
        />
      </section>

      <StatsStoreProvider value={statsStore}>
        <StatEntryProvider value={statEntry}>
          <GameStats game={game} currentUserId={currentUserId} />
        </StatEntryProvider>
      </StatsStoreProvider>

      <div ref={announcerRef} className="sr-only" aria-live="polite" aria-atomic={true} />
    </>
  );
}

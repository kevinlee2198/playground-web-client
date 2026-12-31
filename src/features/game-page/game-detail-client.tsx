"use client";

import { GameStats } from "@/features/stats/game-stats";
import { AnswerPanel } from "@/features/game-page/answer-panel";
import { useIsComing } from "@/features/game/answers/answerable-game";
import { GameDetailActions } from "@/features/game-page/game-detail-actions";
import { GameDetailHero } from "@/features/game-page/game-detail-hero";
import { GameMediaSection } from "@/features/game-page/media/game-media-section";
import { GameParticipants } from "@/features/game-page/game-participants";
import { InvitationActionCard } from "@/features/game-page/invitation-action-card";
import { ownAthlete } from "@/features/game/own-athlete";
import { sideName } from "@/features/game/score/side-name";
import { SignInToSeeWho } from "@/features/game-page/sign-in-to-see-who";
import { GameStatus, GameVisibility, ParticipationType } from "@/graphql/enums.generated";
import { createStatsStore } from "@/features/stats/stats-grid/stats-store";
import { StatEntryProvider, useNewStatEntry } from "@/features/stats/stats-grid/use-stat-entry";
import { StatsStoreProvider } from "@/features/stats/stats-grid/use-stats-store";
import { NotLive } from "@/components/playground/not-live";
import { useGameEvents } from "@/features/game-page/use-game-events";
import type { Edge, ForwardPageInfo } from "@/lib/graphql-connection";
import type { GameStatsSnapshot } from "@/features/stats/categories";
import type { GameMediaFragment } from "@/features/game-page/media/game-media.generated";
import { useTranslations } from "next-intl";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { GameDetailFragment } from "@/features/game/game-detail.generated";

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

  const liveState = useGameEvents(pageGame, { onGame: swapGame, onStats: statsStore.swap });

  const prevPageGameRef = useRef(pageGame);
  useLayoutEffect(() => {
    if (prevPageGameRef.current !== pageGame) {
      prevPageGameRef.current = pageGame;
      swapGame(pageGame);
      if (initialStats) statsStore.fill(initialStats);
    }
  }, [pageGame, initialStats, statsStore]);

  const hasNames =
    currentUserId !== null ||
    game.visibility !== GameVisibility.LINK ||
    game.recording !== null;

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
      } else if (prev.gameStatus === "CANCELLED") {
        message = t("game.actions.resume");
      }
    } else if (prev.sides.length !== game.sides.length) {
      const prevIds = new Set(prev.sides.map(({ id }) => id));
      const newSide = game.sides.find(({ id }) => !prevIds.has(id));
      if (!newSide) {
        message = t("game.live.participantRemoved");
      } else if (hasNames || newSide.name) {
        message = t("game.live.participantAdded", {
          name: sideName(newSide, game.participationType, t),
        });
      }
    } else if (game.participationType === ParticipationType.INDIVIDUAL) {
      const takenSideIds = new Set(
        prev.sides.filter(({ athletes }) => athletes.length > 0).map(({ id }) => id),
      );
      const sideVacated = game.sides.some(
        ({ id, athletes }) => athletes.length === 0 && takenSideIds.has(id),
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
  }, [game, hasNames, t]);

  const isComing = useIsComing(game);

  const isAthlete =
    game.viewerAthlete !== null || ownAthlete(game.sides, currentUserId) !== undefined;

  const canContribute = game.canAddMedia;

  const hasOpenTeam = game.sides.some(({ canJoin }) => canJoin);

  return (
    <StatsStoreProvider value={statsStore}>
      <NotLive state={liveState} isSignedIn={currentUserId !== null} />

      <GameDetailHero game={game} hasNames={hasNames} />

      {game.viewerInvitation && game.gameStatus !== GameStatus.CANCELLED && (
        <InvitationActionCard
          invitation={game.viewerInvitation}
          isAthlete={isAthlete}
          canJoinTeam={hasOpenTeam}
          canJoinGame={game.canJoin}
        />
      )}

      <AnswerPanel game={game} isComing={isComing} isSignedIn={currentUserId !== null} />

      <GameDetailActions game={game} isSignedIn={currentUserId !== null} />

      <section className="mt-8">
        {hasNames ? (
          <GameParticipants game={game} currentUserId={currentUserId} isComing={isComing} />
        ) : (
          <SignInToSeeWho />
        )}
      </section>

      <section className="mt-8">
        <GameMediaSection
          game={game}
          initialMedia={initialMedia}
          initialPageInfo={initialMediaPageInfo}
          canContribute={canContribute}
          currentUserId={currentUserId}
          canModerateMedia={game.canModerateMedia}
          gameVisibility={game.visibility}
        />
      </section>

      {hasNames && (
        <StatEntryProvider value={statEntry}>
          <GameStats game={game} currentUserId={currentUserId} />
        </StatEntryProvider>
      )}

      <div ref={announcerRef} className="sr-only" aria-live="polite" aria-atomic={true} />
    </StatsStoreProvider>
  );
}

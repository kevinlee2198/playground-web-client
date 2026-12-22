import { BackButton } from "@/components/game/back-button";
import { GameDetailClient } from "@/components/game/live/game-detail-client";
import { GameDetailHero } from "@/components/game/game-detail-hero";
import { GameVisibility } from "@/graphql/enums.generated";
import { redirect } from "@/i18n/navigation";
import { auth } from "@/lib/auth";
import { getFormatFromMetadata, isKnownSport } from "@/lib/constants";
import { normalizeGameMediaEdges } from "@/lib/game-media";
import { formatAddress } from "@/lib/location-utils";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { loadGame, loadViewerId } from "./load-game";
import { loadGameStats } from "./load-game-stats";

interface PageProps {
  params: Promise<{ locale: string; id: string }>;
}

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { id } = await params;
  const t = await getTranslations();

  try {
    const game = await loadGame(id);

    if (game && isKnownSport(game.sportType)) {
      const sportFormat = getFormatFromMetadata(game.metadata);
      const sport = t(`sports.${game.sportType}`);
      return {
        title: `${sport} Game | Playground`,
        description: sportFormat ? `${sport} - ${t(`sportFormats.${sportFormat}`)}` : sport,
      };
    }
  } catch (error) {
    console.error("Failed to fetch game for metadata:", error);
  }

  return {
    title: t("game.detailTitle"),
  };
}

export default async function GameDetailPage({ params }: PageProps) {
  const { id } = await params;
  const t = await getTranslations();

  const session = await auth.api.getSession({ headers: await headers() });
  const isSignedIn = Boolean(session?.user);

  const [loadedGame, currentUserId] = await Promise.all([
    loadGame(id),
    isSignedIn ? loadViewerId() : null,
  ]);

  if (
    !isSignedIn &&
    (!loadedGame || loadedGame.visibility === GameVisibility.PRIVATE)
  ) {
    redirect({ href: "/", locale: await getLocale() });
  }

  if (!loadedGame) {
    notFound();
  }

  const { media, ...game } = loadedGame;
  const stats = isSignedIn ? await loadGameStats(game) : {};

  const locationText = game.location
    ? formatAddress(game.location.address)
    : null;

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 lg:px-8">
      <div className="mb-6">
        <BackButton label={t("game.detail.backToGames")} />
      </div>

      <GameDetailClient
        game={game}
        initialMedia={normalizeGameMediaEdges(media.edges)}
        initialMediaPageInfo={media.pageInfo}
        initialStats={stats}
        currentUserId={currentUserId}
      >
        <GameDetailHero game={game} locationText={locationText} />
      </GameDetailClient>
    </div>
  );
}

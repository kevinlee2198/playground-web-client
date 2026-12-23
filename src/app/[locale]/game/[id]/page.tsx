import { BackButton } from "@/components/game/back-button";
import { GameDetailClient } from "@/components/game/live/game-detail-client";
import { GameDetailHero } from "@/components/game/game-detail-hero";
import { pageFor } from "@/components/playground/page-for";
import { SignInState } from "@/components/playground/sign-in-state";
import { getFormatFromMetadata, isKnownSport } from "@/lib/constants";
import { normalizeGameMediaEdges } from "@/lib/game-media";
import type { Viewer } from "@/lib/graphql/access-token";
import { asViewer } from "@/lib/graphql/as-viewer";
import { formatAddress } from "@/lib/location-utils";
import { loadGameStats } from "@/lib/stats/load-game-stats";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound, unstable_rethrow } from "next/navigation";
import { loadViewerId, loadVisibleGame } from "./load-game";

interface PageProps {
  params: Promise<{ locale: string; id: string }>;
}

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { id } = await params;
  const t = await getTranslations();

  try {
    const asked = await asViewer((viewer) => loadVisibleGame(id, viewer));
    const game = asked.kind === "asked" ? asked.value : null;
    if (!game) return { title: t("game.detailTitle"), robots: { index: false } };

    if (isKnownSport(game.sportType)) {
      const sportFormat = getFormatFromMetadata(game.metadata);
      const sport = t(`sports.${game.sportType}`);
      return {
        title: `${sport} Game | Playground`,
        description: sportFormat ? `${sport} - ${t(`sportFormats.${sportFormat}`)}` : sport,
      };
    }
  } catch (error) {
    unstable_rethrow(error);
    console.error("Failed to fetch game for metadata:", error);
  }

  return {
    title: t("game.detailTitle"),
  };
}

export default function GameDetailPage({ params }: PageProps) {
  return pageFor("anyone", (viewer) => renderGame(params, viewer));
}

async function renderGame(params: PageProps["params"], viewer: Viewer | null) {
  const { id } = await params;
  const t = await getTranslations();

  const [loadedGame, currentUserId] = await Promise.all([
    loadVisibleGame(id, viewer),
    viewer ? loadViewerId() : null,
  ]);

  if (!loadedGame) {
    if (!viewer) return <SignInState />;
    notFound();
  }

  const { media, ...game } = loadedGame;
  const stats = await loadGameStats(game);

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

import { loadViewerId } from "@/components/auth/load-viewer-id";
import { BackButton } from "@/features/game-page/back-button";
import { GameDetailClient } from "@/features/game-page/game-detail-client";
import { pageFor } from "@/components/playground/page-for";
import { PageNotLoaded } from "@/components/playground/page-not-loaded";
import { SignInState } from "@/components/playground/sign-in-state";
import { getFormatFromMetadata, isKnownSport } from "@/lib/constants";
import type { Viewer } from "@/lib/graphql/access-token";
import { asViewer } from "@/lib/graphql/as-viewer";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { loadVisibleGame } from "@/features/game-page/load-game";

interface PageProps {
  params: Promise<{ locale: string; id: string }>;
  searchParams: Promise<{ token?: string | string[] }>;
}

async function gameAskedFor({ params, searchParams }: PageProps) {
  const [{ id }, { token }] = await Promise.all([params, searchParams]);
  return { id, token: typeof token === "string" ? token : undefined };
}

export async function generateMetadata(props: PageProps): Promise<Metadata> {
  const { id, token } = await gameAskedFor(props);
  const t = await getTranslations();

  const asked = await asViewer((viewer) => loadVisibleGame(id, token, viewer));
  const read = asked.kind === "asked" ? asked.value : null;
  if (read?.kind === "failed") return { title: t("game.detailTitle") };
  if (read?.kind !== "loaded") {
    return { title: t("game.detailTitle"), robots: { index: false } };
  }

  const { sportType, metadata } = read.data;
  if (!isKnownSport(sportType)) return { title: t("game.detailTitle") };

  const sportFormat = getFormatFromMetadata(metadata);
  const sport = t(`sports.${sportType}`);
  return {
    title: `${sport} Game | Playground`,
    description: sportFormat ? `${sport} - ${t(`sportFormats.${sportFormat}`)}` : sport,
  };
}

export default function GameDetailPage(props: PageProps) {
  return pageFor("anyone", (viewer) => renderGame(props, viewer));
}

async function renderGame(props: PageProps, viewer: Viewer | null) {
  const { id, token } = await gameAskedFor(props);
  const t = await getTranslations();

  const [loadedGame, viewerId] = await Promise.all([
    loadVisibleGame(id, token, viewer),
    viewer ? loadViewerId() : null,
  ]);

  if (loadedGame.kind === "notFound" && viewer) notFound();
  if (loadedGame.kind === "notFound" || loadedGame.kind === "signIn") return <SignInState />;
  if (loadedGame.kind === "failed" || (viewerId && viewerId.kind !== "loaded")) {
    return <PageNotLoaded />;
  }

  const { media, stats, ...game } = loadedGame.data;

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 lg:px-8">
      <div className="mb-6">
        <BackButton label={t("game.detail.backToGames")} />
      </div>

      <GameDetailClient
        game={game}
        initialMedia={media.edges}
        initialMediaPageInfo={media.pageInfo}
        initialStats={stats}
        currentUserId={viewerId && viewerId.data}
      />
    </div>
  );
}

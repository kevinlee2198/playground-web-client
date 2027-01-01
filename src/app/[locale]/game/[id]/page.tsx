import { loadViewerId } from "@/components/auth/load-viewer-id";
import { BackButton } from "@/features/game-page/back-button";
import { GameDetailClient } from "@/features/game-page/game-detail-client";
import { pageFor } from "@/components/playground/page-for";
import { PageNotLoaded } from "@/components/playground/page-not-loaded";
import { SignInState } from "@/components/playground/sign-in-state";
import { GameVisibility } from "@/graphql/enums.generated";
import { getFormatFromMetadata, isKnownSport } from "@/lib/constants";
import { formatGameDate } from "@/lib/game-date";
import type { Viewer } from "@/lib/graphql/access-token";
import { asViewer } from "@/lib/graphql/as-viewer";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { loadVisibleGame } from "@/features/game-page/load-game";
import { opensForEveryone } from "@/features/game/game-link";

const NOT_IN_SEARCH: Metadata = { robots: { index: false } };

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
  if (read?.kind !== "loaded") return NOT_IN_SEARCH;

  const game = read.data;
  const isByLink = game.visibility === GameVisibility.LINK;
  if (!isByLink && !opensForEveryone(game.visibility)) return NOT_IN_SEARCH;

  const hiddenFromSearch = isByLink ? NOT_IN_SEARCH : {};
  if (!isKnownSport(game.sportType)) return { title: t("game.detailTitle"), ...hiddenFromSearch };

  const sport = t(`sports.${game.sportType}`);
  const sportFormat = isByLink ? null : getFormatFromMetadata(game.metadata);
  const day = formatGameDate(await getFormatter(), game, "day");
  return {
    title: `${sport} Game | Playground`,
    description: [sport, sportFormat && t(`sportFormats.${sportFormat}`), day]
      .filter(Boolean)
      .join(" - "),
    ...hiddenFromSearch,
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
  if (loadedGame.kind === "notFound" || loadedGame.kind === "signIn") {
    return <SignInState title={t("common.errors.notAvailable")} />;
  }
  if (loadedGame.kind === "failed" || (viewerId && viewerId.kind !== "loaded")) {
    return <PageNotLoaded />;
  }

  const { media, stats, changes, ...game } = loadedGame.data;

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
        seesChanges={changes !== null}
        currentUserId={viewerId && viewerId.data}
      />
    </div>
  );
}

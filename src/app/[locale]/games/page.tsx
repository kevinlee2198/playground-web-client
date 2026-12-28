import { loadDiscoverGames, loadMyGames } from "@/app/api/read/games/load-games";
import { DiscoverFeed } from "@/components/game/discover-feed";
import { discoverSearchOf } from "@/components/game/discover-search";
import { GameInfiniteList } from "@/components/game/game-infinite-list";
import { GameListControls } from "@/components/game/game-list-controls";
import { gameListSearchOf } from "@/components/game/game-list-search";
import { GamePageTabs } from "@/components/game/game-page-tabs";
import { pageFor } from "@/components/playground/page-for";
import { PageLoadError } from "@/components/playground/page-load-error";
import { buttonVariants } from "@/components/ui/button-variants";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { TypographyH1 } from "@/components/ui/typography";
import type { GameFilterInput } from "@/graphql/inputs.generated";
import { LatestParamsProvider } from "@/hooks/use-latest-params";
import { Link } from "@/i18n/navigation";
import { Gamepad2 } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

export const metadata: Metadata = {
  title: "Games | Playground",
  description: "Browse and manage your games",
  robots: { index: false },
};

type QueryParams = Record<string, string | string[] | undefined>;

interface PageProps {
  searchParams: Promise<QueryParams>;
}

const HEADING_ID = "games-heading";

export default function GamesPage({ searchParams }: PageProps) {
  return pageFor("person", () => renderGames(searchParams));
}

async function renderGames(searchParams: PageProps["searchParams"]) {
  const queryParams = await searchParams;
  const t = await getTranslations();
  const activeTab = queryParams.tab === "discover" ? "discover" : "my";

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6 flex items-center justify-between">
        <TypographyH1 id={HEADING_ID} className="text-3xl">
          {t("nav.games")}
        </TypographyH1>
        <Link href="/game" className={buttonVariants()}>
          {t("game.actions.create")}
        </Link>
      </div>

      <LatestParamsProvider>
        <GamePageTabs activeTab={activeTab} />

        {activeTab === "discover"
          ? await renderDiscover(queryParams)
          : await renderMyGames(queryParams)}
      </LatestParamsProvider>
    </main>
  );
}

async function renderDiscover(queryParams: QueryParams) {
  const search = discoverSearchOf(queryParams);
  const games = await loadDiscoverGames({
    input: search.initialFilters,
    sort: [search.initialSort],
  });
  if (games.kind !== "loaded") return <PageLoadError headingId={HEADING_ID} />;

  return (
    <div className="mt-6">
      <DiscoverFeed
        firstPage={games.data}
        {...search}
        showDistancePresets={true}
        showFollowing={true}
      />
    </div>
  );
}

async function renderMyGames(queryParams: QueryParams) {
  const t = await getTranslations();
  const { filters, myGamesFilter, sort } = gameListSearchOf(queryParams);

  const input: GameFilterInput = { ...filters };
  if (myGamesFilter === "invited") {
    input.invitedToMe = true;
    delete input.myGames;
  } else if (myGamesFilter === "managing") {
    input.organizedByMe = true;
    delete input.myGames;
  }

  const games = await loadMyGames({ input, sort: [sort] });
  if (games.kind !== "loaded") return <PageLoadError headingId={HEADING_ID} />;

  return (
    <GameListControls>
      {games.data.edges.length === 0 ? (
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Gamepad2 />
            </EmptyMedia>
            <EmptyTitle className="font-display font-semibold">
              {t("game.noGames")}
            </EmptyTitle>
            <EmptyDescription>
              {t("game.noGamesDescription")}
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Link href="/games" className={buttonVariants()}>
              {t("game.filters.clearFilters")}
            </Link>
          </EmptyContent>
        </Empty>
      ) : (
        <GameInfiniteList firstPage={games.data} filters={input} sort={sort} />
      )}
    </GameListControls>
  );
}

import { loadDiscoverGames, loadMyGames } from "@/app/api/read/games/load-games";
import { DiscoverFeed } from "@/components/game/discover-feed";
import { discoverSearchOf } from "@/components/game/discover-search";
import { GameInfiniteList } from "@/components/game/game-infinite-list";
import { GameListFilters } from "@/components/game/game-list-filters";
import { GameListSort } from "@/components/game/game-list-sort";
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
import { GameSortField, SortDirection } from "@/graphql/enums.generated";
import type { GameFilterInput } from "@/graphql/inputs.generated";
import { Link } from "@/i18n/navigation";
import { isKnownSport, StatusChoices, StatusesByChoice } from "@/lib/constants";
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

      <GamePageTabs activeTab={activeTab} />

      {activeTab === "discover"
        ? await renderDiscover(queryParams)
        : await renderMyGames(queryParams)}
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

  const statusChoice =
    StatusChoices.find((choice) => choice === queryParams.gameStatus) ?? null;

  const filters: GameFilterInput = {
    startAfter:
      typeof queryParams.startAfter === "string" && queryParams.startAfter
        ? queryParams.startAfter
        : undefined,
    startBefore:
      typeof queryParams.startBefore === "string" && queryParams.startBefore
        ? queryParams.startBefore
        : undefined,
    sportType: isKnownSport(queryParams.sportType) ? queryParams.sportType : undefined,
    gameStatuses: statusChoice ? StatusesByChoice[statusChoice] : undefined,
    myGames: queryParams.myGames === "true" ? true : undefined,
    invitedToMe: queryParams.invitedToMe === "true" ? true : undefined,
  };

  const myGamesFilter =
    typeof queryParams.myGamesFilter === "string"
      ? queryParams.myGamesFilter
      : undefined;

  const validSortFields = Object.values(GameSortField) as string[];
  const validSortDirs = Object.values(SortDirection) as string[];
  const sortField = validSortFields.includes(queryParams.sortField as string)
    ? (queryParams.sortField as GameSortField)
    : GameSortField.START_DATE;
  const sortDirection = validSortDirs.includes(queryParams.sortDir as string)
    ? (queryParams.sortDir as SortDirection)
    : SortDirection.DESC;

  const input: GameFilterInput = { ...filters };
  if (myGamesFilter === "invited") {
    input.invitedToMe = true;
    delete input.myGames;
  } else if (myGamesFilter === "managing") {
    input.organizedByMe = true;
    delete input.myGames;
  }

  const games = await loadMyGames({
    input,
    sort: [{ field: sortField, direction: sortDirection }],
  });
  if (games.kind !== "loaded") return <PageLoadError headingId={HEADING_ID} />;

  return (
    <div className="mt-6 flex flex-col lg:flex-row gap-6">
      <aside className="lg:w-64 shrink-0">
        <GameListFilters currentFilters={filters} statusChoice={statusChoice} />
      </aside>

      <div className="flex-1">
        <GameListSort
          currentSort={{ field: sortField, direction: sortDirection }}
          myGames={filters.myGames === true}
          myGamesFilter={myGamesFilter}
        />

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
          <GameInfiniteList
            firstPage={games.data}
            filters={input}
            sort={{ field: sortField, direction: sortDirection }}
          />
        )}
      </div>
    </div>
  );
}

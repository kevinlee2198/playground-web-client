import { DiscoverFeed } from "@/components/game/discover-feed";
import { GameInfiniteList } from "@/components/game/game-infinite-list";
import { GameListFilters } from "@/components/game/game-list-filters";
import { GameListSort } from "@/components/game/game-list-sort";
import { GamePageTabs } from "@/components/game/game-page-tabs";
import { pageFor } from "@/components/playground/page-for";
import { buttonVariants } from "@/components/ui/button-variants";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { TypographyH1, TypographyP } from "@/components/ui/typography";
import { GameSortField, GameStatus, SortDirection } from "@/graphql/enums.generated";
import type { GameFilterInput } from "@/graphql/inputs.generated";
import { Link } from "@/i18n/navigation";
import {
  FeedStatusChoices,
  isKnownSport,
  StatusChoices,
  StatusesByChoice,
} from "@/lib/constants";
import { authRequest } from "@/lib/graphql/request";
import {
  milesToMeters,
  parseLocationParams,
  parseRadiusParam,
} from "@/lib/location-detection";
import { cn } from "@/lib/utils";
import { Gamepad2 } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { DiscoverGamesDocument, FilteredGamesDocument } from "./games-page.generated";

export const metadata: Metadata = {
  title: "Games | Playground",
  description: "Browse and manage your games",
  robots: { index: false },
};

interface PageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default function GamesPage({ searchParams }: PageProps) {
  return pageFor("person", () => renderGames(searchParams));
}

async function renderGames(searchParams: PageProps["searchParams"]) {
  const queryParams = await searchParams;
  const t = await getTranslations();

  const activeTab =
    typeof queryParams.tab === "string" &&
    (queryParams.tab === "discover" || queryParams.tab === "my")
      ? queryParams.tab
      : "my";

  const validSportType = isKnownSport(queryParams.sportType)
    ? queryParams.sportType
    : undefined;

  const offeredChoices = activeTab === "discover" ? FeedStatusChoices : StatusChoices;
  const statusChoice =
    offeredChoices.find((choice) => choice === queryParams.gameStatus) ?? null;
  const gameStatuses = statusChoice ? StatusesByChoice[statusChoice] : undefined;

  if (activeTab === "discover") {
    const parsedLocation = parseLocationParams(queryParams);
    const distanceMiles = parseRadiusParam(queryParams.radius);
    const hasNearLocation = !!parsedLocation;

    const lookbackDays = statusChoice === GameStatus.COMPLETE ? 30 : 7;
    const discoverStartAfterDate = new Date();
    discoverStartAfterDate.setDate(
      discoverStartAfterDate.getDate() - lookbackDays,
    );

    const thirtyDaysOut = new Date();
    thirtyDaysOut.setDate(thirtyDaysOut.getDate() + 30);

    const discoverFilters: GameFilterInput = {
      startAfter: discoverStartAfterDate.toISOString(),
      sportType: validSportType,
      gameStatuses,
      nearLocation: parsedLocation
        ? {
            latitude: parsedLocation.latitude,
            longitude: parsedLocation.longitude,
            radiusMeters: milesToMeters(distanceMiles),
          }
        : undefined,
    };

    if (!parsedLocation) {
      discoverFilters.startBefore = thirtyDaysOut.toISOString();
    }

    const discoverSortField = hasNearLocation
      ? GameSortField.DISTANCE
      : GameSortField.START_DATE;
    const discoverSortDirection = hasNearLocation
      ? SortDirection.ASC
      : SortDirection.DESC;

    const { data } = await authRequest(DiscoverGamesDocument, {
      input: discoverFilters,
      sort: [{ field: discoverSortField, direction: discoverSortDirection }],
    });
    const discoverGames = data?.games;

    if (!discoverGames) {
      return (
        <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
          <div className="mb-6 flex items-center justify-between">
            <TypographyH1 className="text-3xl">
              {t("nav.games")}
            </TypographyH1>
            <Link href="/game" className={buttonVariants()}>
              {t("game.actions.create")}
            </Link>
          </div>
          <GamePageTabs activeTab={activeTab} />
          <div className="mt-6 rounded-lg border border-destructive bg-destructive/10 p-6 text-center">
            <TypographyP className="text-lg font-semibold text-destructive">
              {t("game.errors.loadError")}
            </TypographyP>
            <Link
              href="/games"
              className={cn(buttonVariants({ variant: "outline" }), "mt-4")}
            >
              {t("common.actions.retry")}
            </Link>
          </div>
        </main>
      );
    }

    return (
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-6 flex items-center justify-between">
          <TypographyH1 className="text-3xl">
            {t("nav.games")}
          </TypographyH1>
          <Link href="/game" className={buttonVariants()}>
            {t("game.actions.create")}
          </Link>
        </div>

        <GamePageTabs activeTab={activeTab} />

        <div className="mt-6">
          <DiscoverFeed
            initialEdges={discoverGames.edges}
            initialPageInfo={discoverGames.pageInfo}
            initialFilters={discoverFilters}
            statusChoice={statusChoice}
            initialSort={{
              field: discoverSortField,
              direction: discoverSortDirection,
            }}
            locationName={parsedLocation?.locationName ?? null}
            hasLocation={hasNearLocation}
            distanceMiles={distanceMiles}
            showDistancePresets={true}
            showFollowing={true}
          />
        </div>
      </main>
    );
  }

  const filters: GameFilterInput = {
    startAfter:
      typeof queryParams.startAfter === "string" && queryParams.startAfter
        ? queryParams.startAfter
        : undefined,
    startBefore:
      typeof queryParams.startBefore === "string" && queryParams.startBefore
        ? queryParams.startBefore
        : undefined,
    sportType: validSportType,
    gameStatuses,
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

  const { data } = await authRequest(FilteredGamesDocument, {
    input,
    sort: [{ field: sortField, direction: sortDirection }],
  });
  const games = data?.games;

  if (!games) {
    return (
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-6 flex items-center justify-between">
          <TypographyH1 className="text-3xl">
            {t("nav.games")}
          </TypographyH1>
          <Link href="/game" className={buttonVariants()}>
            {t("game.actions.create")}
          </Link>
        </div>
        <GamePageTabs activeTab={activeTab} />
        <div className="mt-6 rounded-lg border border-destructive bg-destructive/10 p-6 text-center">
          <TypographyP className="text-lg font-semibold text-destructive">
            {t("game.errors.loadError")}
          </TypographyP>
          <Link
            href="/games"
            className={cn(buttonVariants({ variant: "outline" }), "mt-4")}
          >
            {t("common.actions.retry")}
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6 flex items-center justify-between">
        <TypographyH1 className="text-3xl">{t("nav.games")}</TypographyH1>
        <Link href="/game" className={buttonVariants()}>
          {t("game.actions.create")}
        </Link>
      </div>

      <GamePageTabs activeTab={activeTab} />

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

          {games.edges.length === 0 ? (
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
              initialEdges={games.edges}
              initialPageInfo={games.pageInfo}
              filters={input}
              sort={{ field: sortField, direction: sortDirection }}
            />
          )}
        </div>
      </div>
    </main>
  );
}

import { loadFeedGames } from "@/app/[locale]/feed/actions";
import { DiscoverFeed } from "@/components/game/discover-feed";
import { ActivityFeed } from "@/components/feed/activity-feed";
import { IntegratedHero } from "@/components/home/integrated-hero";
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
import { auth } from "@/lib/auth";
import { isGameStatus, isKnownSport } from "@/lib/constants";
import { request } from "@/lib/graphql/request";
import {
  milesToMeters,
  parseLocationParams,
  parseRadiusParam,
} from "@/lib/location-detection";
import { cn } from "@/lib/utils";
import { Users } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { headers } from "next/headers";
import { HomeGamesDocument } from "./home.generated";

interface HomePageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function HomePage({ searchParams }: HomePageProps) {
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session?.user) {
    return <PublicHomePage searchParams={searchParams} />;
  }

  return <AuthenticatedHomePage />;
}

async function AuthenticatedHomePage() {
  const t = await getTranslations();
  const feedData = await loadFeedGames(10);

  if (!feedData) {
    return (
      <main className="mx-auto max-w-2xl px-4 py-8">
        <div className="rounded-lg border border-destructive bg-destructive/10 p-6 text-center">
          <TypographyP className="text-lg font-semibold text-destructive">
            {t("feed.error")}
          </TypographyP>
          <Link
            href="/"
            className={cn(buttonVariants({ variant: "outline" }), "mt-4")}
          >
            {t("common.actions.retry")}
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-2xl px-4 py-8">
      <div className="mb-6">
        <TypographyH1 className="text-3xl">{t("feed.title")}</TypographyH1>
      </div>

      {feedData.edges.length === 0 ? (
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Users />
            </EmptyMedia>
            <EmptyTitle className="font-display font-semibold">
              {t("feed.empty.title")}
            </EmptyTitle>
            <EmptyDescription>{t("feed.empty.description")}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Link
              href="/game"
              className={cn(buttonVariants(), "w-full")}
            >
              {t("game.actions.createPrompt")}
            </Link>
            <Link
              href="/search"
              className={cn(buttonVariants({ variant: "outline" }), "w-full")}
            >
              {t("feed.empty.findPeople")}
            </Link>
          </EmptyContent>
        </Empty>
      ) : (
        <ActivityFeed
          initialEdges={feedData.edges}
          initialPageInfo={feedData.pageInfo}
        />
      )}
    </main>
  );
}

async function PublicHomePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const queryParams = await searchParams;
  const t = await getTranslations();

  const parsedLocation = parseLocationParams(queryParams);
  const distanceMiles = parseRadiusParam(queryParams.radius);
  const hasNearLocation = !!parsedLocation;

  const validSportType = isKnownSport(queryParams.sportType)
    ? queryParams.sportType
    : undefined;

  const validGameStatus = isGameStatus(queryParams.gameStatus)
    ? queryParams.gameStatus
    : undefined;

  const lookbackDays = validGameStatus === GameStatus.COMPLETE ? 30 : 7;
  const startAfterDate = new Date();
  startAfterDate.setDate(startAfterDate.getDate() - lookbackDays);

  const thirtyDaysOut = new Date();
  thirtyDaysOut.setDate(thirtyDaysOut.getDate() + 30);

  const filters: GameFilterInput = {
    startAfter: startAfterDate.toISOString(),
    sportType: validSportType,
    gameStatus: validGameStatus,
    nearLocation: parsedLocation
      ? {
          latitude: parsedLocation.latitude,
          longitude: parsedLocation.longitude,
          radiusMeters: milesToMeters(distanceMiles),
        }
      : undefined,
  };

  if (!parsedLocation) {
    filters.startBefore = thirtyDaysOut.toISOString();
  }

  const sortField = hasNearLocation
    ? GameSortField.DISTANCE
    : GameSortField.START_DATE;
  const sortDirection = hasNearLocation
    ? SortDirection.ASC
    : SortDirection.DESC;

  const { data } = await request(HomeGamesDocument, {
    input: filters,
    sort: [{ field: sortField, direction: sortDirection }],
  });
  const games = data?.games;

  if (!games) {
    return (
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="rounded-lg border border-destructive bg-destructive/10 p-6 text-center">
          <TypographyP className="text-lg font-semibold text-destructive">
            {t("game.errors.loadError")}
          </TypographyP>
          <Link
            href="/"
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
      <IntegratedHero>
        <DiscoverFeed
          initialEdges={games.edges}
          initialPageInfo={games.pageInfo}
          initialFilters={filters}
          initialSort={{ field: sortField, direction: sortDirection }}
          locationName={parsedLocation?.locationName ?? null}
          hasLocation={hasNearLocation}
          distanceMiles={distanceMiles}
          showDistancePresets={false}
          showInlineCta={true}
        />
      </IntegratedHero>
    </main>
  );
}

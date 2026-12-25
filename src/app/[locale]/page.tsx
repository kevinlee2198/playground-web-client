import { FeedGamesDocument } from "@/app/api/read/feed-games/feed-games.generated";
import { DiscoverFeed } from "@/components/game/discover-feed";
import { ActivityFeed } from "@/components/feed/activity-feed";
import { IntegratedHero } from "@/components/home/integrated-hero";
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
import { FeedStatusChoices, isKnownSport, StatusesByChoice } from "@/lib/constants";
import { readFor } from "@/lib/graphql/read-for";
import { request } from "@/lib/graphql/request";
import {
  milesToMeters,
  parseLocationParams,
  parseRadiusParam,
} from "@/lib/location-detection";
import { cn } from "@/lib/utils";
import { Users } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { HomeGamesDocument } from "./home.generated";

interface HomePageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default function HomePage({ searchParams }: HomePageProps) {
  return pageFor("anyone", (viewer) => (viewer ? renderFeed() : renderPublicHome(searchParams)));
}

async function renderFeed() {
  const t = await getTranslations();
  const feed = await readFor(
    "person",
    FeedGamesDocument,
    { first: 10 },
    ({ followingActivityFeed }) => followingActivityFeed,
  );

  if (feed.kind !== "loaded") {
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

      {feed.data.edges.length === 0 ? (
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
          initialEdges={feed.data.edges}
          initialPageInfo={feed.data.pageInfo}
        />
      )}
    </main>
  );
}

async function renderPublicHome(searchParams: HomePageProps["searchParams"]) {
  const queryParams = await searchParams;
  const t = await getTranslations();

  const parsedLocation = parseLocationParams(queryParams);
  const distanceMiles = parseRadiusParam(queryParams.radius);
  const hasNearLocation = !!parsedLocation;

  const validSportType = isKnownSport(queryParams.sportType)
    ? queryParams.sportType
    : undefined;

  const statusChoice =
    FeedStatusChoices.find((choice) => choice === queryParams.gameStatus) ?? null;
  const gameStatuses = statusChoice ? StatusesByChoice[statusChoice] : undefined;

  const lookbackDays = statusChoice === GameStatus.COMPLETE ? 30 : 7;
  const startAfterDate = new Date();
  startAfterDate.setDate(startAfterDate.getDate() - lookbackDays);

  const thirtyDaysOut = new Date();
  thirtyDaysOut.setDate(thirtyDaysOut.getDate() + 30);

  const filters: GameFilterInput = {
    startAfter: startAfterDate.toISOString(),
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
          statusChoice={statusChoice}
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

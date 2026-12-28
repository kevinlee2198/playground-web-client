import { loadFeedGames } from "@/app/api/read/feed-games/load-feed-games";
import { loadDiscoverGames } from "@/app/api/read/games/load-games";
import { DiscoverFeed } from "@/components/game/discover-feed";
import { discoverSearchOf } from "@/components/game/discover-search";
import { ActivityFeed } from "@/components/feed/activity-feed";
import { IntegratedHero } from "@/components/home/integrated-hero";
import { pageFor } from "@/components/playground/page-for";
import { PageNotLoaded } from "@/components/playground/page-not-loaded";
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
import { LatestParamsProvider } from "@/hooks/use-latest-params";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { Users } from "lucide-react";
import { getTranslations } from "next-intl/server";

interface HomePageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default function HomePage({ searchParams }: HomePageProps) {
  return pageFor("anyone", (viewer) => (viewer ? renderFeed() : renderPublicHome(searchParams)));
}

async function renderFeed() {
  const t = await getTranslations();
  const feed = await loadFeedGames({});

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
        <ActivityFeed firstPage={feed.data} />
      )}
    </main>
  );
}

async function renderPublicHome(searchParams: HomePageProps["searchParams"]) {
  const search = discoverSearchOf(await searchParams);
  const games = await loadDiscoverGames({
    input: search.initialFilters,
    sort: [search.initialSort],
  });
  if (games.kind !== "loaded") return <PageNotLoaded />;

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <IntegratedHero>
        <LatestParamsProvider>
          <DiscoverFeed
            firstPage={games.data}
            {...search}
            showDistancePresets={false}
            showInlineCta={true}
          />
        </LatestParamsProvider>
      </IntegratedHero>
    </main>
  );
}

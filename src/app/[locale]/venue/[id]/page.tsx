import { pageFor } from "@/components/playground/page-for";
import { PageLoadError } from "@/components/playground/page-load-error";
import { PageNotLoaded } from "@/components/playground/page-not-loaded";
import { SignInState } from "@/components/playground/sign-in-state";
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { TypographyH2 } from "@/components/ui/typography";
import { loadDiscoverGames } from "@/features/find-games/reads/load-games";
import { GameCardGrid } from "@/features/game/game-card-grid";
import { ComingGames } from "@/features/venue/coming-games";
import { comingGamesAt } from "@/features/venue/coming-games-at";
import { VenueGamesSkeleton } from "@/features/venue/venue-games-skeleton";
import { VenueHeader } from "@/features/venue/venue-header";
import { LatestGamesAtVenueDocument, VenuePageDocument } from "@/features/venue/venue-page.generated";
import { asViewer } from "@/lib/graphql/as-viewer";
import { readFor } from "@/lib/graphql/read-for";
import { CalendarDays } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { cache, Suspense, type ReactNode } from "react";

interface PageProps {
  params: Promise<{ locale: string; id: string }>;
}

const readVenue = cache((id: string) =>
  readFor("anyone", VenuePageDocument, { id }, ({ venue }) => venue),
);

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  const asked = await asViewer(() => readVenue(id));
  const venue =
    asked.kind === "asked" && asked.value.kind === "loaded" ? asked.value.data : null;

  return {
    title: venue ? `${venue.name}, ${venue.address.city} | Playground` : "Venue | Playground",
    robots: { index: false },
  };
}

export default function VenuePage({ params }: PageProps) {
  return pageFor("anyone", () => renderVenue(params));
}

async function renderVenue(params: PageProps["params"]) {
  const { id } = await params;
  const venue = await readVenue(id);
  if (venue.kind === "notFound") notFound();
  if (venue.kind === "signIn") return <SignInState />;
  if (venue.kind === "failed") return <PageNotLoaded />;

  const t = await getTranslations("venues");
  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 lg:px-8">
      <VenueHeader venue={venue.data} />
      <Suspense fallback={<VenueGamesSkeleton />}>
        <div className="flex flex-col gap-8">
          <GamesSection id="coming-games" title={t("comingGames")}>
            <ComingPart venueId={venue.data.id} />
          </GamesSection>
          <LatestSection venueId={venue.data.id} />
        </div>
      </Suspense>
    </div>
  );
}

async function ComingPart({ venueId }: { venueId: string }) {
  const search = comingGamesAt(venueId);
  const games = await loadDiscoverGames(search);
  if (games.kind !== "loaded") return <PageLoadError headingId="coming-games" />;
  if (games.data.edges.length > 0) return <ComingGames firstPage={games.data} search={search} />;

  const t = await getTranslations("venues");
  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <CalendarDays />
        </EmptyMedia>
        <EmptyTitle className="font-display font-semibold">{t("noneComing")}</EmptyTitle>
      </EmptyHeader>
    </Empty>
  );
}

async function LatestSection({ venueId }: { venueId: string }) {
  const games = await readFor(
    "anyone",
    LatestGamesAtVenueDocument,
    { venueId },
    ({ games }) => games.edges,
  );
  if (games.kind === "loaded" && games.data.length === 0) return null;

  const t = await getTranslations("venues");
  return (
    <GamesSection id="latest-games" title={t("latestGames")}>
      {games.kind === "loaded" ? (
        <GameCardGrid edges={games.data} showFollowing={false} showPlace={false} />
      ) : (
        <PageLoadError headingId="latest-games" />
      )}
    </GamesSection>
  );
}

interface GamesSectionProps {
  id: string;
  title: string;
  children: ReactNode;
}

function GamesSection({ id, title, children }: GamesSectionProps) {
  return (
    <section aria-labelledby={id}>
      <TypographyH2 id={id} className="mb-4 border-b-0 pb-0 text-xl">
        {title}
      </TypographyH2>
      {children}
    </section>
  );
}

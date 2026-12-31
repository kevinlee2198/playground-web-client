import { loadViewerId } from "@/components/auth/load-viewer-id";
import { pageFor } from "@/components/playground/page-for";
import { PageNotLoaded } from "@/components/playground/page-not-loaded";
import { SignInState } from "@/components/playground/sign-in-state";
import { NewGamePage } from "@/features/game-page/form/new-game-page";
import { PlayedGameForm } from "@/features/game-page/form/played-game-form";
import { loadChosenVenue } from "@/features/game-page/reads/load-chosen-venue";
import { SportType } from "@/graphql/enums.generated";
import { getFormats } from "@/lib/constants";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { z } from "zod";

interface PageProps {
  searchParams: Promise<Partial<Record<"venue" | "sport" | "format" | "day", string | string[]>>>;
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: t("game.played.add"), robots: { index: false } };
}

export default function PlayedGamePage({ searchParams }: PageProps) {
  return pageFor("person", () => renderPlayedGame(searchParams));
}

async function renderPlayedGame(searchParams: PageProps["searchParams"]) {
  const asked = await searchParams;
  const [viewerId, venue] = await Promise.all([loadViewerId(), loadChosenVenue(asked.venue)]);
  if (venue.kind === "notFound") notFound();
  if (viewerId.kind === "signIn" || venue.kind === "signIn") return <SignInState />;
  if (viewerId.kind !== "loaded" || venue.kind === "failed") return <PageNotLoaded />;

  const { data: sportType } = z.enum(SportType).safeParse(asked.sport);
  return (
    <NewGamePage way="add">
      <PlayedGameForm
        viewerId={viewerId.data}
        sportType={sportType}
        format={sportType && getFormats(sportType).find((format) => format === asked.format)}
        day={z.iso.date().safeParse(asked.day).data}
        venue={venue.data}
      />
    </NewGamePage>
  );
}

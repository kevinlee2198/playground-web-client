import { ChosenVenueDocument } from "@/features/game-page/form/chosen-venue.generated";
import { CreateGameForm } from "@/features/game-page/form/create-game-form";
import { NewGamePage } from "@/features/game-page/form/new-game-page";
import { loadGroupsToAddTo } from "@/features/game-page/reads/load-groups-to-add-to";
import { pageFor } from "@/components/playground/page-for";
import { PageNotLoaded } from "@/components/playground/page-not-loaded";
import { SignInState } from "@/components/playground/sign-in-state";
import { readFor } from "@/lib/graphql/read-for";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";

interface PageProps {
  searchParams: Promise<{ venue?: string | string[]; group?: string | string[] }>;
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: t("game.actions.create"), robots: { index: false } };
}

export default function CreateGamePage({ searchParams }: PageProps) {
  return pageFor("person", () => renderCreateGame(searchParams));
}

async function renderCreateGame(searchParams: PageProps["searchParams"]) {
  const { venue: venueId, group: groupId } = await searchParams;
  const [read, groups] = await Promise.all([
    typeof venueId === "string" && venueId
      ? readFor("person", ChosenVenueDocument, { id: venueId }, ({ venue }) => venue)
      : null,
    loadGroupsToAddTo(),
  ]);
  if (read?.kind === "notFound") notFound();
  if (read?.kind === "signIn" || groups.kind === "signIn") return <SignInState />;
  if (read?.kind === "failed") return <PageNotLoaded />;

  const groupsRead = groups.kind === "loaded" ? groups.data : null;
  return (
    <NewGamePage way="plan">
      <CreateGameForm
        startDate={new Date()}
        venue={read && read.data}
        groups={groupsRead}
        openedFrom={groupsRead?.find(({ id }) => id === groupId)}
      />
    </NewGamePage>
  );
}

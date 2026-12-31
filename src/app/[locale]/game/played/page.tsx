import { loadViewerId } from "@/components/auth/load-viewer-id";
import { pageFor } from "@/components/playground/page-for";
import { PageNotLoaded } from "@/components/playground/page-not-loaded";
import { SignInState } from "@/components/playground/sign-in-state";
import { NewGamePage } from "@/features/game-page/form/new-game-page";
import { PlayedGameForm } from "@/features/game-page/form/played-game-form";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: t("game.played.add"), robots: { index: false } };
}

export default function PlayedGamePage() {
  return pageFor("person", renderPlayedGame);
}

async function renderPlayedGame() {
  const viewerId = await loadViewerId();
  if (viewerId.kind === "signIn") return <SignInState />;
  if (viewerId.kind !== "loaded") return <PageNotLoaded />;

  return (
    <NewGamePage way="add">
      <PlayedGameForm viewerId={viewerId.data} />
    </NewGamePage>
  );
}

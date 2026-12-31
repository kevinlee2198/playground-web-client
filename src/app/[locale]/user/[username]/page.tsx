import { GameCardSkeleton } from "@/features/game/game-card-skeleton";
import { GameHistory } from "@/features/profile/game-history";
import { pageFor } from "@/components/playground/page-for";
import { PageNotLoaded } from "@/components/playground/page-not-loaded";
import { SignInState } from "@/components/playground/sign-in-state";
import { ProfileHeader } from "@/features/profile/profile-header";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { TypographyH2, TypographyMuted } from "@/components/ui/typography";
import type { Viewer } from "@/lib/graphql/access-token";
import { asViewer } from "@/lib/graphql/as-viewer";
import { readFor } from "@/lib/graphql/read-for";
import { EyeOff, Lock } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { cache, Suspense } from "react";
import { ProfileGamesDocument } from "@/features/profile/profile-games.generated";
import { ProfilePageDocument } from "@/features/profile/profile-page.generated";

interface PageProps {
  params: Promise<{ locale: string; username: string }>;
}

const readProfile = cache((username: string) =>
  readFor("anyone", ProfilePageDocument, { username }, ({ user }) => user),
);

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { username } = await params;
  const asked = await asViewer(() => readProfile(username));
  const user =
    asked.kind === "asked" && asked.value.kind === "loaded" ? asked.value.data : null;

  return {
    title: user ? `${user.displayName} | Playground` : "Profile | Playground",
    description: user
      ? `View ${user.displayName}'s profile on Playground`
      : "User profile",
  };
}

async function GameHistorySection({
  userId,
  isOwnProfile,
}: {
  userId: string;
  isOwnProfile: boolean;
}) {
  const games = await readFor("anyone", ProfileGamesDocument, { userId }, (data) => data.games);
  return (
    <GameHistory games={games.kind === "loaded" ? games.data : null} isOwnProfile={isOwnProfile} />
  );
}

function GameHistorySkeleton() {
  return (
    <section>
      <Skeleton className="mb-4 h-7 w-36" />
      <div className="grid gap-4 sm:grid-cols-2">
        {[0, 1, 2, 3].map((i) => (
          <GameCardSkeleton key={i} />
        ))}
      </div>
    </section>
  );
}

async function PrivateProfileNotice() {
  const t = await getTranslations("profile.privateProfile");
  return (
    <section
      aria-labelledby="private-profile-heading"
      className="flex flex-col items-center justify-center rounded-lg border border-dashed py-16 text-center"
    >
      <Lock className="mb-4 h-10 w-10 text-muted-foreground" aria-hidden="true" />
      <TypographyH2
        id="private-profile-heading"
        className="border-b-0 pb-0 text-xl"
      >
        {t("title")}
      </TypographyH2>
      <TypographyMuted className="mt-2 max-w-sm">
        {t("description")}
      </TypographyMuted>
    </section>
  );
}

async function HiddenGameHistory({ displayName }: { displayName: string }) {
  const t = await getTranslations("profile.games");
  return (
    <section>
      <TypographyH2 className="mb-4 text-xl font-semibold">
        {t("title")}
      </TypographyH2>
      <Empty className="border-none py-12">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <EyeOff />
          </EmptyMedia>
          <EmptyTitle className="font-display font-semibold">
            {t("hiddenTitle")}
          </EmptyTitle>
          <EmptyDescription>
            {t("hiddenDescription", { name: displayName })}
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    </section>
  );
}

export default function UserProfilePage({ params }: PageProps) {
  return pageFor("anyone", (viewer) => renderUserProfile(params, viewer));
}

async function renderUserProfile(params: PageProps["params"], viewer: Viewer | null) {
  const { username } = await params;
  const profile = await readProfile(username);
  if (profile.kind === "notFound") notFound();
  if (profile.kind === "signIn") return <SignInState />;
  if (profile.kind === "failed") return <PageNotLoaded />;
  const user = profile.data;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <ProfileHeader user={user} isAuthenticated={viewer !== null} />

      {!user.profileVisible ? (
        <PrivateProfileNotice />
      ) : !user.gameHistoryVisible ? (
        <HiddenGameHistory displayName={user.displayName} />
      ) : (
        <Suspense fallback={<GameHistorySkeleton />}>
          <GameHistorySection userId={user.id} isOwnProfile={user.canUpdate} />
        </Suspense>
      )}
    </div>
  );
}

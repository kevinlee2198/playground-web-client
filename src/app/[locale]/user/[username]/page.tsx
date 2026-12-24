import { CurrentUserDocument } from "@/app/api/read/current-user/current-user.generated";
import { GameCardSkeleton } from "@/components/game/game-card-skeleton";
import { GameHistory } from "@/components/profile/game-history";
import { pageFor } from "@/components/playground/page-for";
import { ProfileHeader } from "@/components/profile/profile-header";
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
import { resourceFragment } from "@/lib/graphql-fragments";
import { authQuery, query } from "@/lib/graphql-request";
import { readFor } from "@/lib/graphql/read-for";
import { authRequest } from "@/lib/graphql/request";
import { canSeeFullProfile } from "@/lib/types/follow";
import { EyeOff, Lock } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { cache, Suspense } from "react";
import { ProfileGamesDocument } from "./profile-games.generated";

interface PageProps {
  params: Promise<{ locale: string; username: string }>;
}

const getCachedUserDisplayName = cache(async (username: string) => {
  const response = await query({
    user: {
      __args: { input: { username } },
      displayName: true,
    },
  });
  return response.data?.user;
});

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { username } = await params;
  const user = await getCachedUserDisplayName(username);

  return {
    title: user ? `${user.displayName} | Playground` : "Profile | Playground",
    description: user
      ? `View ${user.displayName}'s profile on Playground`
      : "User profile",
  };
}

function buildUserQuery(username: string) {
  return {
    user: {
      __args: { input: { username } },
      id: true,
      username: true,
      firstName: true,
      lastName: true,
      displayName: true,
      biography: true,
      profileVisibility: true,
      profilePicture: resourceFragment,
      followerCount: true,
      followingCount: true,
      viewerFollowsUser: true,
      userFollowsViewer: true,
      viewerSentFollowRequest: { id: true },
      gameHistoryVisible: true,
    },
  };
}

async function GameHistorySection({ userId }: { userId: string }) {
  const { data } = await authRequest(ProfileGamesDocument, { userId });
  return <GameHistory games={data?.games ?? null} />;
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
  const isAuthenticated = viewer !== null;

  const [currentUser, userResponse] = await Promise.all([
    isAuthenticated ? readFor("person", CurrentUserDocument, {}, ({ me }) => me) : null,
    isAuthenticated
      ? authQuery(buildUserQuery(username))
      : query(buildUserQuery(username)),
  ]);

  const isOwnProfile =
    currentUser?.kind === "loaded" && currentUser.data.username === username;

  const user = userResponse.data?.user;

  if (!user) {
    notFound();
  }

  const isPrivateProfile = !canSeeFullProfile(user, isOwnProfile);

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <ProfileHeader
        user={user}
        isOwnProfile={isOwnProfile}
        isAuthenticated={isAuthenticated}
      />

      {isPrivateProfile ? (
        <PrivateProfileNotice />
      ) : !user.gameHistoryVisible ? (
        <HiddenGameHistory displayName={user.displayName} />
      ) : (
        <Suspense fallback={<GameHistorySkeleton />}>
          <GameHistorySection userId={user.id} />
        </Suspense>
      )}
    </main>
  );
}

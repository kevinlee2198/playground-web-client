import { fetchCurrentUser } from "@/components/auth/actions";
import { GameCardSkeleton } from "@/components/game/game-card-skeleton";
import { GameHistory } from "@/components/profile/game-history";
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
import {
  GameSortField,
  SortDirection,
} from "@/lib/constants";
import { auth } from "@/lib/auth";
import {
  gameMetadataFragment,
  gameRecordingFields,
  participantNodeFragment,
  resourceFragment,
} from "@/lib/graphql-fragments";
import { authQuery, query } from "@/lib/graphql-request";
import { EnumType } from "json-to-graphql-query";
import { EyeOff, Lock } from "lucide-react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { cache, Suspense } from "react";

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

function buildGamesQuery(userId: number) {
  return {
    games: {
      __args: {
        input: { userId: userId },
        sort: [
          {
            field: new EnumType(GameSortField.START_DATE),
            direction: new EnumType(SortDirection.DESC),
          },
        ],
        first: 5,
      },
      edges: {
        cursor: true,
        node: {
          id: true,
          startDate: true,
          ...gameRecordingFields,
          endDate: true,
          sportType: true,
          metadata: gameMetadataFragment,
          gameStatus: true,
          viewerGameRole: true,
          visibility: true,
          location: {
            name: true,
            address: {
              city: true,
              state: true,
              country: true,
            },
          },
          participants: {
            __args: { first: 10 },
            edges: {
              cursor: true,
              node: participantNodeFragment,
            },
          },
        },
      },
      pageInfo: {
        hasNextPage: true,
      },
    },
  };
}

async function GameHistorySection({
  userId,
  isAuthenticated,
}: {
  userId: number;
  isAuthenticated: boolean;
}) {
  const gamesResponse = isAuthenticated
    ? await authQuery(buildGamesQuery(userId))
    : await query(buildGamesQuery(userId));
  return (
    <GameHistory
      userId={String(userId)}
      initialGames={gamesResponse.data?.games}
    />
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

export default async function UserProfilePage({ params }: PageProps) {
  const { username } = await params;

  const reqHeaders = await headers();
  const session = await auth.api.getSession({ headers: reqHeaders });
  const isAuthenticated = !!session?.user?.id;

  const [currentUserResult, userResponse] = await Promise.all([
    isAuthenticated ? fetchCurrentUser() : Promise.resolve(null),
    isAuthenticated
      ? authQuery(buildUserQuery(username))
      : query(buildUserQuery(username)),
  ]);

  const currentUser =
    currentUserResult?.status === "authenticated"
      ? currentUserResult.user
      : null;
  const isOwnProfile = currentUser?.username === username;

  const user = userResponse.data?.user;

  if (!user) {
    notFound();
  }

  const isPrivateProfile =
    !isOwnProfile &&
    user.profileVisibility === "PRIVATE" &&
    user.viewerFollowsUser !== true;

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
          <GameHistorySection
            userId={user.id}
            isAuthenticated={isAuthenticated}
          />
        </Suspense>
      )}
    </main>
  );
}

import { pageFor } from "@/components/playground/page-for";
import { PageNotLoaded } from "@/components/playground/page-not-loaded";
import { SignInState } from "@/components/playground/sign-in-state";
import { buttonVariants } from "@/components/ui/button-variants";
import { TypographyH1, TypographyMuted, TypographyP } from "@/components/ui/typography";
import { SportIcon } from "@/features/game/sport-icon";
import { communityPath } from "@/features/membership/community-path";
import { JoinButtons, SignInToJoin } from "@/features/membership/join-button";
import { JoinPageDocument } from "@/features/membership/join-page.generated";
import { Link, redirect } from "@/i18n/navigation";
import type { Viewer } from "@/lib/graphql/access-token";
import { readFor } from "@/lib/graphql/read-for";
import { cn } from "@/lib/utils";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";

interface PageProps {
  params: Promise<{ token: string }>;
}

export const metadata: Metadata = {
  title: "Invitation | Playground",
  robots: { index: false },
};

export default function JoinPage({ params }: PageProps) {
  return pageFor("anyone", (viewer) => renderInvitation(params, viewer));
}

async function renderInvitation(params: PageProps["params"], viewer: Viewer | null) {
  const { token } = await params;
  const read = await readFor("anyone", JoinPageDocument, { token }, ({ inviteLink }) => inviteLink);
  if (read.kind === "failed") return <PageNotLoaded />;
  if (read.kind === "signIn") return <SignInState />;

  const t = await getTranslations();
  const path = read.kind === "loaded" ? communityPath(read.data.community) : null;
  if (read.kind === "notFound" || !path) {
    return (
      <div className="flex min-h-[50vh] flex-col items-center justify-center px-4 py-8">
        <TypographyH1 className="text-3xl text-balance">{t("membership.join.gone")}</TypographyH1>
      </div>
    );
  }

  const { community, sport, namesArePublic, team, viewerTeam, viewerIsIn, canBeCaptain } = read.data;
  if (viewerIsIn && !team) redirect({ href: path, locale: await getLocale() });

  const isPlaying = viewerIsIn || viewerTeam !== null;
  return (
    <div className="mx-auto flex min-h-[50vh] max-w-md flex-col items-center justify-center gap-6 px-4 py-8 text-center">
      <div className="flex max-w-full flex-col items-center gap-2">
        <TypographyMuted>{t("membership.join.invitedTo")}</TypographyMuted>
        <TypographyH1 className="max-w-full text-3xl wrap-anywhere">
          {(team ?? community).name}
        </TypographyH1>
        {team ? (
          <TypographyMuted className="max-w-full wrap-anywhere">{community.name}</TypographyMuted>
        ) : null}
        {sport ? (
          <TypographyMuted className="flex items-center gap-1.5">
            <SportIcon sportType={sport} size="sm" />
            {t(`sports.${sport}`)}
          </TypographyMuted>
        ) : null}
      </div>
      {namesArePublic && !isPlaying ? (
        <TypographyMuted>
          {team
            ? t("membership.join.playingIsPublic", { team: team.name })
            : t("membership.join.namesArePublic")}
        </TypographyMuted>
      ) : null}
      {isPlaying ? (
        <TypographyP className="wrap-anywhere">
          {viewerTeam
            ? t("membership.join.onAnotherTeam", { team: viewerTeam.name })
            : t("membership.join.onTheTeam")}
        </TypographyP>
      ) : null}
      {viewer && (canBeCaptain || !isPlaying) ? (
        <JoinButtons token={token} path={path} canJoin={!isPlaying} canBeCaptain={canBeCaptain} />
      ) : null}
      {isPlaying ? (
        <Link
          href={`${path}?tab=teams`}
          className={cn(
            buttonVariants({ variant: "outline" }),
            "h-auto min-h-11 max-w-full shrink py-2 whitespace-normal wrap-anywhere",
          )}
        >
          {t("common.actions.goTo", { name: community.name })}
        </Link>
      ) : null}
      {viewer ? null : (
        <div className="flex flex-col items-center gap-2">
          <SignInToJoin />
          <TypographyMuted>{t("membership.join.needsAccount")}</TypographyMuted>
        </div>
      )}
    </div>
  );
}

import { FocusOnArrival } from "@/components/playground/arrival";
import { pageFor } from "@/components/playground/page-for";
import { PageNotLoaded } from "@/components/playground/page-not-loaded";
import { SignInState } from "@/components/playground/sign-in-state";
import { TypographyH1, TypographyMuted } from "@/components/ui/typography";
import { SportIcon } from "@/features/game/sport-icon";
import { communityPath } from "@/features/membership/community-path";
import { JoinButton, SignInToJoin } from "@/features/membership/join-button";
import { AlreadyInDocument, JoinPageDocument } from "@/features/membership/join-page.generated";
import { CommunityKind } from "@/graphql/enums.generated";
import { redirect } from "@/i18n/navigation";
import type { Viewer } from "@/lib/graphql/access-token";
import { readFor } from "@/lib/graphql/read-for";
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
        <FocusOnArrival />
        <TypographyH1 className="text-3xl text-balance">{t("membership.join.gone")}</TypographyH1>
      </div>
    );
  }

  const { community, sport, namesArePublic } = read.data;
  if (viewer) {
    const isGroup = community.kind === CommunityKind.GROUP;
    const mine = await readFor(
      "person",
      AlreadyInDocument,
      { id: community.id, isGroup },
      ({ group, league }) => (group ?? league)?.viewerMember,
    );
    if (mine.kind === "loaded") redirect({ href: path, locale: await getLocale() });
  }

  return (
    <div className="mx-auto flex min-h-[50vh] max-w-md flex-col items-center justify-center gap-6 px-4 py-8 text-center">
      <div className="flex max-w-full flex-col items-center gap-2">
        <TypographyMuted>{t("membership.join.invitedTo")}</TypographyMuted>
        <TypographyH1 className="max-w-full text-3xl wrap-anywhere">{community.name}</TypographyH1>
        {sport ? (
          <TypographyMuted className="flex items-center gap-1.5">
            <SportIcon sportType={sport} size="sm" />
            {t(`sports.${sport}`)}
          </TypographyMuted>
        ) : null}
      </div>
      {namesArePublic ? (
        <TypographyMuted>{t("membership.join.namesArePublic")}</TypographyMuted>
      ) : null}
      {viewer ? (
        <JoinButton token={token} path={path} />
      ) : (
        <div className="flex flex-col items-center gap-2">
          <SignInToJoin />
          <TypographyMuted>{t("membership.join.needsAccount")}</TypographyMuted>
        </div>
      )}
    </div>
  );
}

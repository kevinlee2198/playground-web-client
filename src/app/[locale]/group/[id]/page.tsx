import { FocusOnArrival } from "@/components/playground/arrival";
import { pageFor } from "@/components/playground/page-for";
import { PageNotLoaded } from "@/components/playground/page-not-loaded";
import { PageTabs } from "@/components/playground/page-tabs";
import { SignInState } from "@/components/playground/sign-in-state";
import { TypographyH1, TypographyMuted } from "@/components/ui/typography";
import { GroupActions } from "@/features/group/group-actions";
import { GroupPageDocument } from "@/features/group/group-page.generated";
import { GroupPartSkeleton } from "@/features/group/group-part-skeleton";
import { NextPart } from "@/features/group/next-part";
import { ResultsPart } from "@/features/group/results-part";
import { PeoplePart } from "@/features/membership/people-part";
import { GroupStatus } from "@/graphql/enums.generated";
import { LatestParamsProvider } from "@/hooks/use-latest-params";
import { asViewer } from "@/lib/graphql/as-viewer";
import { readFor } from "@/lib/graphql/read-for";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { cache, Suspense } from "react";

interface PageProps {
  params: Promise<{ locale: string; id: string }>;
}

const HEADING_ID = "group-name";

const readGroup = cache((id: string) =>
  readFor("person", GroupPageDocument, { id }, ({ group }) => group),
);

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  const asked = await asViewer(() => readGroup(id));
  const group =
    asked.kind === "asked" && asked.value.kind === "loaded" ? asked.value.data : null;

  return {
    title: group ? `${group.name} | Playground` : "Group | Playground",
    robots: { index: false },
  };
}

export default function GroupPage({ params }: PageProps) {
  return pageFor("person", () => renderGroup(params));
}

async function renderGroup(params: PageProps["params"]) {
  const { id } = await params;
  const read = await readGroup(id);
  if (read.kind === "notFound") notFound();
  if (read.kind === "signIn") return <SignInState />;
  if (read.kind === "failed") return <PageNotLoaded />;

  const group = read.data;
  const t = await getTranslations();
  const details = [
    group.sportType && t(`sports.${group.sportType}`),
    group.status === GroupStatus.ARCHIVED && t("groups.closed"),
  ].filter(Boolean);

  return (
    <LatestParamsProvider>
      <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 lg:px-8">
        <FocusOnArrival />
        <div className="mb-6 flex items-start justify-between gap-4">
          <div className="min-w-0 space-y-2">
            <TypographyH1 id={HEADING_ID} className="text-left text-3xl wrap-anywhere">
              {group.name}
            </TypographyH1>
            {details.length > 0 ? <TypographyMuted>{details.join(" · ")}</TypographyMuted> : null}
          </div>
          <GroupActions group={group} />
        </div>

        <PageTabs
          tabs={[
            {
              value: "next",
              label: t("groups.tabs.next"),
              content: (
                <Suspense fallback={<GroupPartSkeleton />}>
                  <NextPart group={group} headingId={HEADING_ID} />
                </Suspense>
              ),
            },
            {
              value: "results",
              label: t("groups.tabs.results"),
              content: (
                <Suspense fallback={<GroupPartSkeleton />}>
                  <ResultsPart group={group} headingId={HEADING_ID} />
                </Suspense>
              ),
            },
            {
              value: "people",
              label: t("membership.title"),
              content: (
                <Suspense fallback={<GroupPartSkeleton />}>
                  <PeoplePart
                    of={{ groupId: group.id }}
                    headingId={HEADING_ID}
                    viewerMemberId={group.viewerMember?.id}
                    canInvite={group.canInvite}
                    canAddMember={group.canAddMember}
                  />
                </Suspense>
              ),
            },
          ]}
        />
      </div>
    </LatestParamsProvider>
  );
}

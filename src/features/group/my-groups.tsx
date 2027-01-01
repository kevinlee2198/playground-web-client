"use client";

import { LoadMore } from "@/components/playground/load-more";
import { readMyGroups } from "@/features/group/reads/read-my-groups";
import { CommunityLink } from "@/features/league/community-link";
import { GroupStatus } from "@/graphql/enums.generated";
import { useNextPages, type Page } from "@/hooks/use-next-pages";
import { useTranslations } from "next-intl";
import type { GroupRowFragment } from "./my-groups.generated";

function groupRowId(groupId: string) {
  return `group-${groupId}`;
}

export function MyGroups({ firstPage }: { firstPage: Page<{ node: GroupRowFragment }> }) {
  const t = useTranslations("groups");
  const { edges, hasNextPage, isPending, failure, loadNextPage } = useNextPages(
    firstPage,
    (after) => readMyGroups({ after }),
  );

  return (
    <>
      <ul className="grid gap-2 sm:grid-cols-2">
        {edges.map(({ node: { id, name, sportType, status } }) => (
          <li key={id} id={groupRowId(id)}>
            <CommunityLink
              href={`/group/${id}`}
              name={name}
              sportType={sportType}
              detail={status === GroupStatus.ARCHIVED ? t("closed") : null}
            />
          </li>
        ))}
      </ul>

      {hasNextPage ? (
        <LoadMore
          headingId={groupRowId(edges[edges.length - 1].node.id)}
          onLoadMore={loadNextPage}
          isLoading={isPending}
          failure={failure}
          className="mt-4"
        />
      ) : null}
    </>
  );
}

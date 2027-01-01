import { LoadError } from "@/components/playground/load-error";
import { LoadMore } from "@/components/playground/load-more";
import { LoadingStatus } from "@/components/ui/loading-status";
import { ScrollArea } from "@/components/ui/scroll-area";
import { TypographySmall } from "@/components/ui/typography";
import type { GroupPeopleQuery } from "@/features/game-page/reads/group-people.generated";
import type { GroupToAddToFragment } from "@/features/game-page/reads/groups-to-add-to.generated";
import { readGroupPeople } from "@/features/game-page/reads/read-group-people";
import { FoundPerson } from "@/features/search/found-person";
import { useFirstPage } from "@/hooks/use-first-page";
import { useNextPages } from "@/hooks/use-next-pages";
import { useTranslations } from "next-intl";
import { useId, useRef } from "react";
import { type FoundPlayer, playersAmong } from "./search-players";

const PAGE_SIZE = 20;

export type GroupOfPeople = Pick<GroupToAddToFragment, "id" | "name">;

interface GroupPeopleProps {
  group: GroupOfPeople;
  viewerId: string;
  chosenIds: ReadonlySet<string>;
  onChoose: (person: FoundPlayer, nextToFocus: HTMLElement | undefined) => void;
}

export function GroupPeople({ isHidden, ...props }: GroupPeopleProps & { isHidden: boolean }) {
  const { group, viewerId } = props;
  const t = useTranslations("common.pending");
  const titleId = useId();
  const { firstPage, failure, isReadingAgain, readAgain } = useFirstPage((signal) =>
    readGroupPeople({ groupId: group.id, first: PAGE_SIZE }, signal),
  );

  const hasNobody =
    firstPage &&
    !firstPage.pageInfo.hasNextPage &&
    playersAmong(firstPage.edges, viewerId).length === 0;
  if (hasNobody) return null;

  return (
    <div hidden={isHidden} className="space-y-2">
      <TypographySmall as="p" id={titleId} className="leading-normal wrap-anywhere">
        {group.name}
      </TypographySmall>
      <LoadingStatus loading={!firstPage && !failure} label={t("loading")} />
      {failure ? (
        <LoadError
          headingId={titleId}
          onRetry={readAgain}
          isLoading={isReadingAgain}
          failure={failure}
          className="py-2"
        />
      ) : null}
      {firstPage ? <GroupPeoplePages firstPage={firstPage} titleId={titleId} {...props} /> : null}
    </div>
  );
}

function GroupPeoplePages({
  firstPage,
  titleId,
  group,
  viewerId,
  chosenIds,
  onChoose,
}: GroupPeopleProps & {
  firstPage: NonNullable<GroupPeopleQuery["group"]>["members"];
  titleId: string;
}) {
  const t = useTranslations("search");
  const listRef = useRef<HTMLUListElement>(null);
  const { edges, hasNextPage, isPending, failure, loadNextPage } = useNextPages(
    firstPage,
    (after) => readGroupPeople({ groupId: group.id, first: PAGE_SIZE, after }),
  );

  function choose(person: FoundPlayer, index: number) {
    const rows = Array.from(listRef.current?.children ?? []);
    const nearestFirst = [...rows.slice(index + 1), ...rows.slice(0, index).toReversed()];
    const buttons = nearestFirst.flatMap((row) => row.querySelector("button") ?? []);
    onChoose(person, buttons.at(0));
  }

  return (
    <ScrollArea className="max-h-[200px]">
      <ul ref={listRef} aria-labelledby={titleId} className="space-y-1">
        {playersAmong(edges, viewerId).map((person, index) => (
          <li key={person.id}>
            <FoundPerson
              name={person.name}
              username={person.username}
              takenAs={chosenIds.has(person.id) ? t("chosen") : null}
              onChoose={() => choose(person, index)}
            />
          </li>
        ))}
      </ul>
      {hasNextPage ? (
        <LoadMore
          headingId={titleId}
          onLoadMore={loadNextPage}
          isLoading={isPending}
          failure={failure}
          className="pt-2"
        />
      ) : null}
    </ScrollArea>
  );
}

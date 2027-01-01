"use client";

import { EndOfList } from "@/components/playground/end-of-list";
import type { AnsweredGame } from "@/features/game/answers/answer-buttons";
import { readGroupDates } from "@/features/group/reads/read-group-dates";
import type { SportType } from "@/graphql/enums.generated";
import { useNextPages, type Page } from "@/hooks/use-next-pages";
import { GroupDate } from "./group-date";
import type { GroupDateFragment } from "./group-date.generated";
import type { GroupGameList } from "./group-game-lists";

function dateId(gameId: string) {
  return `group-date-${gameId}`;
}

export interface GroupDatesProps {
  list: GroupGameList;
  firstPage: Page<{ node: GroupDateFragment }>;
  sportOfGroup: SportType | null;
  onAnswered: (game: AnsweredGame) => void;
}

export function GroupDates({ list, firstPage, sportOfGroup, onAnswered }: GroupDatesProps) {
  const { edges, ...endOfList } = useNextPages(firstPage, (after) =>
    readGroupDates({ ...list, after }),
  );

  return (
    <>
      <ul className="space-y-4">
        {edges.map(({ node }) => (
          <li key={node.id} id={dateId(node.id)}>
            <GroupDate game={node} sportOfGroup={sportOfGroup} onAnswered={onAnswered} />
          </li>
        ))}
      </ul>

      {endOfList.hasNextPage ? (
        <EndOfList {...endOfList} headingId={dateId(edges[edges.length - 1].node.id)} />
      ) : null}
    </>
  );
}

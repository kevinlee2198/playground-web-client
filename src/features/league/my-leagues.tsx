"use client";

import { EndOfList } from "@/components/playground/end-of-list";
import { readMyLeagues } from "@/features/league/reads/read-my-leagues";
import { useNextPages, type Page } from "@/hooks/use-next-pages";
import { CommunityLink } from "./community-link";
import type { LeagueRowFragment } from "./my-leagues.generated";

function leagueRowId(leagueId: string) {
  return `league-${leagueId}`;
}

export function MyLeagues({ firstPage }: { firstPage: Page<{ node: LeagueRowFragment }> }) {
  const { edges, ...endOfList } = useNextPages(firstPage, (after) => readMyLeagues({ after }));

  return (
    <>
      <ul className="grid gap-2 sm:grid-cols-2">
        {edges.map(({ node: { id, name, sportType, currentSeason } }) => (
          <li key={id} id={leagueRowId(id)}>
            <CommunityLink
              href={`/league/${id}`}
              name={name}
              sportType={sportType}
              detail={currentSeason?.name}
            />
          </li>
        ))}
      </ul>

      <EndOfList {...endOfList} headingId={leagueRowId(edges[edges.length - 1].node.id)} />
    </>
  );
}

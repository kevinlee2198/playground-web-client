import { PageLoadError } from "@/components/playground/page-load-error";
import type { loadNextGames } from "./load-next-games";
import { NextGames } from "./next-games";
import { NextGamesSection } from "./next-games-section";
import { WaitingScores } from "./waiting-scores";

interface WhatIsNextProps {
  read: Awaited<ReturnType<typeof loadNextGames>>;
}

export function WhatIsNext({ read }: WhatIsNextProps) {
  const lists = read.kind === "loaded" ? read.data : null;
  const hasGames = lists !== null && lists.nextGames.edges.length > 0;
  const hasScores = lists !== null && lists.waitingScores.edges.length > 0;
  if (lists && !hasGames && !hasScores) return null;

  return (
    <div className="mb-10 space-y-8">
      {!lists || hasGames ? (
        <NextGamesSection>
          {lists ? (
            <NextGames games={lists.nextGames.edges} />
          ) : (
            <PageLoadError headingId="next-games" />
          )}
        </NextGamesSection>
      ) : null}
      {hasScores ? <WaitingScores scores={lists.waitingScores} /> : null}
    </div>
  );
}

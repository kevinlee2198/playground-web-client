import { PageLoadError } from "@/components/playground/page-load-error";
import { TypographyH2 } from "@/components/ui/typography";
import { useTranslations } from "next-intl";
import type { loadNextGames } from "./load-next-games";
import { NextGames } from "./next-games";
import { WaitingScores } from "./waiting-scores";

const HEADING_ID = "next-games-not-loaded";

interface WhatIsNextProps {
  read: Awaited<ReturnType<typeof loadNextGames>>;
}

export function WhatIsNext({ read }: WhatIsNextProps) {
  const t = useTranslations("home");

  if (read.kind !== "loaded") {
    return (
      <section aria-labelledby={HEADING_ID} className="mb-10">
        <TypographyH2 id={HEADING_ID} className="border-b-0 pb-0 text-xl">
          {t("nextGames")}
        </TypographyH2>
        <PageLoadError headingId={HEADING_ID} />
      </section>
    );
  }

  const { nextGames, waitingScores } = read.data;
  const hasGames = nextGames.edges.length > 0;
  const hasScores = waitingScores.edges.length > 0;
  if (!hasGames && !hasScores) return null;

  return (
    <div className="mb-10 space-y-8">
      {hasGames ? <NextGames games={nextGames.edges} /> : null}
      {hasScores ? <WaitingScores scores={waitingScores} /> : null}
    </div>
  );
}

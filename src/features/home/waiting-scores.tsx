import { buttonVariants } from "@/components/ui/button-variants";
import { TypographyH2, TypographyMuted, TypographySmall } from "@/components/ui/typography";
import { isLeagueGame } from "@/features/game/answers/answerable-game";
import { gamePath } from "@/features/game/game-link";
import { gameName } from "@/features/game/game-name";
import { GameTime } from "@/features/game/game-time";
import { isScored } from "@/features/game/score/result-words";
import { GameStatus, ScoreStep } from "@/graphql/enums.generated";
import { Link } from "@/i18n/navigation";
import type { Translator } from "@/i18n/translator";
import { cn } from "@/lib/utils";
import { ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import type { NextGamesQuery } from "./next-games.generated";
import type { WaitingScoreGameFragment } from "./waiting-scores.generated";

const HEADING_ID = "waiting-scores";

function nextStep(game: WaitingScoreGameFragment, t: Translator): string | null {
  const { viewerScoreStep, gameStatus } = game;
  if (!viewerScoreStep) return null;

  const onlyHasToEnd =
    !isLeagueGame(game) &&
    viewerScoreStep === ScoreStep.ENTER &&
    gameStatus === GameStatus.IN_PROGRESS &&
    isScored(game);
  return onlyHasToEnd ? t("game.actions.end") : t(`home.score.${viewerScoreStep}`);
}

export function WaitingScores({ scores }: { scores: NextGamesQuery["waitingScores"] }) {
  const t = useTranslations();

  return (
    <section aria-labelledby={HEADING_ID} className="space-y-3">
      <TypographyH2 id={HEADING_ID} className="border-b-0 pb-0 text-xl">
        {t("home.waitingScores")}
      </TypographyH2>
      <ul className="divide-y overflow-hidden rounded-xl border bg-card text-card-foreground">
        {scores.edges.map(({ node: game }) => (
          <li key={game.id}>
            <Link
              href={gamePath(game)}
              className="flex min-h-11 touch-manipulation items-center gap-3 p-3 transition-colors hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none focus-visible:ring-inset"
            >
              <div className="min-w-0 flex-1 space-y-1">
                <TypographySmall as="p" className="leading-snug text-pretty wrap-anywhere">
                  {gameName(game, t)}
                </TypographySmall>
                <TypographyMuted className="tabular-nums">
                  <GameTime game={game} style="line" />
                </TypographyMuted>
              </div>
              <TypographySmall as="p" className="max-w-2/5 text-right leading-snug">
                {nextStep(game, t)}
              </TypographySmall>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
      {scores.pageInfo.hasNextPage ? (
        <Link
          href="/games?myGames=true&myGamesFilter=scoreWaits"
          className={cn(buttonVariants({ variant: "ghost" }), "-ml-2.5 min-h-11")}
        >
          {t("home.showAll")}
        </Link>
      ) : null}
    </section>
  );
}

"use client";

import { buttonVariants } from "@/components/ui/button-variants";
import { GameCard } from "@/features/game/game-card";
import { GameAnswer } from "@/graphql/enums.generated";
import { Link, useRouter } from "@/i18n/navigation";
import { focusHeading } from "@/lib/focus-heading";
import { cn } from "@/lib/utils";
import { useTranslations } from "next-intl";
import { NextGameLine } from "./next-game-line";
import type { NextGamesQuery } from "./next-games.generated";
import { NEXT_GAMES_ID } from "./next-games-section";

export function NextGames({ games }: { games: NextGamesQuery["nextGames"]["edges"] }) {
  const t = useTranslations();
  const router = useRouter();
  const [first, ...later] = games;

  function readAgainWithoutTheButtons() {
    focusHeading(NEXT_GAMES_ID);
    router.refresh();
  }

  return (
    <>
      <GameCard
        key={first.node.id}
        game={first.node}
        onAnswered={({ viewerAthlete }) => {
          if (viewerAthlete?.answer === GameAnswer.OUT) readAgainWithoutTheButtons();
          else router.refresh();
        }}
      />
      {later.length > 0 ? (
        <ul className="space-y-2">
          {later.map(({ node }) => (
            <li key={node.id}>
              <NextGameLine game={node} onAnswered={readAgainWithoutTheButtons} />
            </li>
          ))}
        </ul>
      ) : null}
      <Link
        href="/games?myGames=true"
        className={cn(buttonVariants({ variant: "ghost" }), "-ml-2.5 min-h-11")}
      >
        {t("home.allMyGames")}
      </Link>
    </>
  );
}

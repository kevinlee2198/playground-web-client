"use client";

import { buttonVariants } from "@/components/ui/button-variants";
import { TypographyH2 } from "@/components/ui/typography";
import { GameCard } from "@/features/game/game-card";
import { GameAnswer } from "@/graphql/enums.generated";
import { Link, useRouter } from "@/i18n/navigation";
import { focusHeading, focusPageTitle } from "@/lib/focus-heading";
import { cn } from "@/lib/utils";
import { useTranslations } from "next-intl";
import { useLayoutEffect } from "react";
import { NextGameLine } from "./next-game-line";
import type { NextGamesQuery } from "./next-games.generated";

const HEADING_ID = "next-games";

export function NextGames({ games }: { games: NextGamesQuery["nextGames"]["edges"] }) {
  const t = useTranslations();
  const router = useRouter();
  const [first, ...later] = games;

  useLayoutEffect(
    () => () => {
      if (document.activeElement?.id === HEADING_ID) focusPageTitle();
    },
    [],
  );

  function readAgainWithoutTheButtons() {
    focusHeading(HEADING_ID);
    router.refresh();
  }

  return (
    <section aria-labelledby={HEADING_ID} className="space-y-3">
      <TypographyH2 id={HEADING_ID} className="border-b-0 pb-0 text-xl">
        {t("home.nextGames")}
      </TypographyH2>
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
    </section>
  );
}

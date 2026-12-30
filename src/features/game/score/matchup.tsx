import type { GameCardFragment } from "@/features/game/game-card.generated";
import { SideList } from "@/features/game/score/side-list";
import { sideName } from "@/features/game/score/side-name";
import { totalOf } from "@/features/game/score/side-scores";
import { TypographyLarge } from "@/components/ui/typography";
import { cn } from "@/lib/utils";
import { useTranslations } from "next-intl";

interface MatchupProps {
  game: Pick<GameCardFragment, "participationType" | "sides">;
  showTotals: boolean;
  className?: string;
}

export function Matchup({ game, showTotals, className }: MatchupProps) {
  const t = useTranslations();
  const sides = game.sides.map((side) => ({
    id: side.id,
    name: sideName(side, game.participationType, t),
    total: showTotals ? totalOf(side.score) : null,
  }));

  if (sides.length !== 2) {
    return (
      <SideList sides={sides} className={cn("max-w-sm text-left", showTotals ? "w-full" : "w-fit")} />
    );
  }
  return (
    <TypographyLarge className={cn("font-heading font-bold text-pretty wrap-anywhere", className)}>
      {`${sides[0].name} ${t("profile.games.vs")} ${sides[1].name}`}
    </TypographyLarge>
  );
}

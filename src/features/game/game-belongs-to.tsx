import { TypographyMuted } from "@/components/ui/typography";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import type { GameBelongsToFragment } from "./game-belongs-to.generated";

interface GameBelongsToProps {
  game: GameBelongsToFragment;
  className?: string;
}

export function GameBelongsTo({ game: { group, league, season }, className }: GameBelongsToProps) {
  const classNames = cn("wrap-anywhere", className);

  if (group) return <TypographyMuted className={classNames}>{group.name}</TypographyMuted>;
  if (!league || !season) return null;

  return (
    <TypographyMuted className={classNames}>
      <Link
        href={`/league/${league.id}?season=${season.id}`}
        className="inline-block rounded-sm py-0.5 underline underline-offset-2 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {`${league.name} · ${season.name}`}
      </Link>
    </TypographyMuted>
  );
}

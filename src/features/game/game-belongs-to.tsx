import { TypographyMuted } from "@/components/ui/typography";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import type { GameBelongsToFragment } from "./game-belongs-to.generated";
import type { GameSideFragment } from "./game-detail.generated";

type SideInDivision = Pick<GameSideFragment, "leagueTeam">;

interface GameBelongsToProps {
  game: GameBelongsToFragment;
  sides?: SideInDivision[];
  className?: string;
}

function sharedDivision(sides: SideInDivision[]) {
  const [first, ...others] = sides.map(({ leagueTeam }) => leagueTeam?.division);
  return others.every((division) => division?.id === first?.id) ? first : null;
}

export function GameBelongsTo({
  game: { group, league, season },
  sides = [],
  className,
}: GameBelongsToProps) {
  const classNames = cn("wrap-anywhere", className);

  if (group) return <TypographyMuted className={classNames}>{group.name}</TypographyMuted>;
  if (!league || !season) return null;

  const division = sharedDivision(sides);
  return (
    <TypographyMuted className={classNames}>
      <Link
        href={`/league/${league.id}?season=${season.id}`}
        className="inline-block rounded-sm py-0.5 underline underline-offset-2 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {[league, season, division].flatMap((part) => part?.name ?? []).join(" · ")}
      </Link>
    </TypographyMuted>
  );
}

import { TypographyP } from "@/components/ui/typography";
import { Link } from "@/i18n/navigation";
import type { SeasonTeamFragment } from "./season-teams.generated";
import { TeamMark } from "./team-mark";

interface SeasonTeamsProps {
  leagueId: string;
  teams: SeasonTeamFragment[];
}

export function SeasonTeams({ leagueId, teams }: SeasonTeamsProps) {
  return (
    <ul className="grid gap-2 sm:grid-cols-2">
      {teams.map(({ id, name, color }) => (
        <li key={id}>
          <Link
            href={`/league/${leagueId}/team/${id}`}
            className="flex h-full touch-manipulation items-center gap-3 rounded-xl border bg-card p-3 text-card-foreground transition-colors hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            <TeamMark color={color} />
            <TypographyP className="min-w-0 font-medium wrap-anywhere">{name}</TypographyP>
          </Link>
        </li>
      ))}
    </ul>
  );
}

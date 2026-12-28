import { TypographyP } from "@/components/ui/typography";
import type { SeasonTeamFragment } from "./season-teams.generated";

const HEX_CODE_OR_NAME = /^(#[0-9a-f]{3,8}|[a-z]+)$/i;

function markStyle(color: string | null) {
  return color && HEX_CODE_OR_NAME.test(color) ? { backgroundColor: color } : undefined;
}

export function SeasonTeams({ teams }: { teams: SeasonTeamFragment[] }) {
  return (
    <ul className="grid gap-2 sm:grid-cols-2">
      {teams.map(({ id, name, color }) => (
        <li
          key={id}
          className="flex items-center gap-3 rounded-xl border bg-card p-3 text-card-foreground"
        >
          <span
            aria-hidden="true"
            className="size-5 shrink-0 rounded-full border bg-muted"
            style={markStyle(color)}
          />
          <TypographyP className="min-w-0 font-medium wrap-anywhere">{name}</TypographyP>
        </li>
      ))}
    </ul>
  );
}

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { TypographyP } from "@/components/ui/typography";
import { MoreHorizontal } from "lucide-react";
import { useTranslations } from "next-intl";
import { CardLink } from "./card-link";
import type { SeasonTeamFragment } from "./season-teams.generated";
import { TeamMark } from "./team-mark";

interface TeamRowProps {
  leagueId: string;
  team: SeasonTeamFragment;
  isSaving: boolean;
  onRename: () => void;
  onRemove: () => void;
}

export function teamMenuId(teamId: string) {
  return `team-menu-${teamId}`;
}

export function TeamRow({ leagueId, team, isSaving, onRename, onRemove }: TeamRowProps) {
  const t = useTranslations();
  const { id, name, color, canUpdate, canDelete } = team;

  return (
    <li className="flex items-center gap-2">
      <div className="min-w-0 flex-1 self-stretch">
        <CardLink href={`/league/${leagueId}/team/${id}`}>
          <TeamMark color={color} />
          <TypographyP className="min-w-0 font-medium wrap-anywhere">{name}</TypographyP>
        </CardLink>
      </div>
      {canUpdate || canDelete ? (
        <DropdownMenu>
          <DropdownMenuTrigger
            disabled={isSaving}
            render={
              <Button
                focusableWhenDisabled
                id={teamMenuId(id)}
                variant="ghost"
                size="icon"
                aria-label={t("game.participants.memberOptions", { name })}
                className="-mr-2 min-h-11 min-w-11"
              />
            }
          >
            <MoreHorizontal aria-hidden="true" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {canUpdate ? (
              <DropdownMenuItem onClick={onRename}>{t("membership.changeName")}</DropdownMenuItem>
            ) : null}
            {canDelete ? (
              <DropdownMenuItem variant="destructive" onClick={onRemove}>
                {t("common.actions.remove")}
              </DropdownMenuItem>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
    </li>
  );
}

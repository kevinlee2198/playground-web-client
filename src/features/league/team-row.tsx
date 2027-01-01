import { personName } from "@/components/playground/person";
import { RowMenu } from "@/components/playground/row-menu";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { TypographyMuted, TypographyP } from "@/components/ui/typography";
import { ShareLink } from "@/features/membership/share-link";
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
  const { id, name, color, captain, canUpdate, canDelete, canInvite } = team;
  const captainLine = captain
    ? t("leagues.teams.captain", { name: personName(captain.person, t) })
    : canInvite && t("leagues.teams.noCaptain");

  return (
    <li className="flex items-center gap-2">
      <div className="min-w-0 flex-1 self-stretch">
        <CardLink href={`/league/${leagueId}/team/${id}`}>
          <TeamMark color={color} />
          <div className="min-w-0">
            <TypographyP className="font-medium wrap-anywhere">{name}</TypographyP>
            {captainLine ? (
              <TypographyMuted className="text-xs wrap-anywhere">{captainLine}</TypographyMuted>
            ) : null}
          </div>
        </CardLink>
      </div>
      {canInvite ? <ShareLink place={{ teamId: id }} team={name} /> : null}
      {canUpdate || canDelete ? (
        <RowMenu id={teamMenuId(id)} name={name} disabled={isSaving}>
          {canUpdate ? (
            <DropdownMenuItem onClick={onRename}>{t("membership.changeName")}</DropdownMenuItem>
          ) : null}
          {canDelete ? (
            <DropdownMenuItem variant="destructive" onClick={onRemove}>
              {t("common.actions.remove")}
            </DropdownMenuItem>
          ) : null}
        </RowMenu>
      ) : null}
    </li>
  );
}

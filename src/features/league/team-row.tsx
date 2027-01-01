import { personName } from "@/components/playground/person";
import { RowMenu } from "@/components/playground/row-menu";
import {
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
} from "@/components/ui/dropdown-menu";
import { TypographyMuted, TypographyP } from "@/components/ui/typography";
import { ShareLink } from "@/features/membership/share-link";
import { useTranslations } from "next-intl";
import { CardLink } from "./card-link";
import type { SeasonTeamFragment } from "./season-teams.generated";
import { TeamMark } from "./team-mark";

interface TeamRowProps {
  leagueId: string;
  team: SeasonTeamFragment;
  divisions: { id: string; name: string }[];
  menuId: string;
  isSaving: boolean;
  onRename: () => void;
  onMove: (divisionId: string | null) => void;
  onRemove: () => void;
}

export function TeamRow({
  leagueId,
  team,
  divisions,
  menuId,
  isSaving,
  onRename,
  onMove,
  onRemove,
}: TeamRowProps) {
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
        <RowMenu id={menuId} name={name} disabled={isSaving}>
          {canUpdate ? (
            <DropdownMenuItem onClick={onRename}>{t("membership.changeName")}</DropdownMenuItem>
          ) : null}
          {canUpdate && divisions.length > 0 ? (
            <DivisionChoice team={team} divisions={divisions} onMove={onMove} />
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

function DivisionChoice({
  team,
  divisions,
  onMove,
}: Pick<TeamRowProps, "team" | "divisions" | "onMove">) {
  const t = useTranslations("leagues.divisions");

  if (!team.canMove) {
    return (
      <DropdownMenuItem disabled className="max-w-56 text-muted-foreground data-disabled:opacity-100">
        {t("teamStays")}
      </DropdownMenuItem>
    );
  }

  return (
    <DropdownMenuRadioGroup value={team.division?.id ?? null} onValueChange={onMove}>
      <DropdownMenuLabel>{t("label")}</DropdownMenuLabel>
      {[...divisions, { id: null, name: t("none") }].map(({ id, name }) => (
        <DropdownMenuRadioItem
          key={id ?? "none"}
          value={id}
          closeOnClick
          className="max-w-56 wrap-anywhere"
        >
          {name}
        </DropdownMenuRadioItem>
      ))}
    </DropdownMenuRadioGroup>
  );
}

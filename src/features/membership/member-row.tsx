import { Person, personName } from "@/components/playground/person";
import { RowMenu } from "@/components/playground/row-menu";
import { Badge } from "@/components/ui/badge";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { TypographyMuted } from "@/components/ui/typography";
import { MemberRole } from "@/graphql/enums.generated";
import { useFocusAfterRow } from "@/hooks/use-focus-after-row";
import { useTranslations } from "next-intl";
import type { ListedMember } from "./reads/load-members";

interface MemberRowProps {
  member: ListedMember;
  isViewer: boolean;
  roles: MemberRole[];
  headingId: string;
  isSaving: boolean;
  onRole: (role: MemberRole) => void;
  onRename: () => void;
  onRemove: () => void;
}

export function memberMenuId(memberId: string) {
  return `member-menu-${memberId}`;
}

export function MemberRow({
  member,
  isViewer,
  roles,
  headingId,
  isSaving,
  onRole,
  onRename,
  onRemove,
}: MemberRowProps) {
  const t = useTranslations();
  const rowRef = useFocusAfterRow(headingId);
  const { id, person, role, gameCount, teams = [], canUpdate, canChangeRole } = member;
  const canRemove = member.canRemove && !isViewer;
  const details = [
    gameCount !== null && t("membership.noAccount"),
    ...teams.map(({ name }) => name),
  ].filter(Boolean);

  return (
    <li ref={rowRef} className="flex min-h-14 items-center gap-3 rounded-lg border px-4 py-2">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-3">
          <Person person={person} />
        </div>
        {details.length > 0 ? (
          <TypographyMuted className="ml-11 text-xs wrap-anywhere">{details.join(" · ")}</TypographyMuted>
        ) : null}
      </div>
      {role === MemberRole.MEMBER ? null : (
        <Badge variant="secondary">{t(`membership.role.${role}`)}</Badge>
      )}
      {canUpdate || canRemove || canChangeRole ? (
        <RowMenu id={memberMenuId(id)} name={personName(person, t)} disabled={isSaving}>
          {canChangeRole
            ? roles
                .filter((other) => other !== role)
                .map((other) => (
                  <DropdownMenuItem key={other} onClick={() => onRole(other)}>
                    {t(`membership.make.${other}`)}
                  </DropdownMenuItem>
                ))
            : null}
          {canUpdate ? (
            <DropdownMenuItem onClick={onRename}>{t("membership.changeName")}</DropdownMenuItem>
          ) : null}
          {canRemove ? (
            <DropdownMenuItem variant="destructive" onClick={onRemove}>
              {t("common.actions.remove")}
            </DropdownMenuItem>
          ) : null}
        </RowMenu>
      ) : null}
    </li>
  );
}

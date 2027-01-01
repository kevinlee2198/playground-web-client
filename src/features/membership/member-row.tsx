import { Person } from "@/components/playground/person";
import { Badge } from "@/components/ui/badge";
import { TypographyMuted } from "@/components/ui/typography";
import { MemberRole } from "@/graphql/enums.generated";
import { useTranslations } from "next-intl";
import type { ListedMember } from "./reads/load-members";

export function memberRowId(memberId: string) {
  return `member-row-${memberId}`;
}

export function MemberRow({ member }: { member: ListedMember }) {
  const t = useTranslations("membership");
  const { id, person, role, gameCount, teams = [] } = member;
  const hasNoAccount = gameCount !== null;
  const details = [hasNoAccount && t("noAccount"), ...teams.map(({ name }) => name)].filter(Boolean);

  return (
    <li id={memberRowId(id)} className="flex min-h-14 items-center gap-3 rounded-lg border px-4 py-2">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-3">
          <Person person={person} />
        </div>
        {details.length > 0 ? (
          <TypographyMuted className="ml-11 text-xs wrap-anywhere">{details.join(" · ")}</TypographyMuted>
        ) : null}
      </div>
      {role === MemberRole.MEMBER ? null : <Badge variant="secondary">{t(`role.${role}`)}</Badge>}
    </li>
  );
}

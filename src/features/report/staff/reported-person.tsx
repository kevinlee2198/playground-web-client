import { TypographyMuted, TypographyP } from "@/components/ui/typography";
import type { Translator } from "@/i18n/translator";
import { useTranslations } from "next-intl";
import type { ReportedPersonFragment } from "./reported-person.generated";

export function namesOf(
  { displayName, firstName, lastName, username }: ReportedPersonFragment,
  t: Translator,
): string[] {
  const fullName = [firstName, lastName].filter(Boolean).join(" ");
  const names = [displayName, fullName, username && `@${username}`].filter(
    (name): name is string => !!name,
  );
  return names.length > 0 ? [...new Set(names)] : [t("common.labels.athlete")];
}

export function ReportedPerson({ person }: { person: ReportedPersonFragment }) {
  const t = useTranslations();
  const [name, ...others] = namesOf(person, t);

  return (
    <span className="min-w-0 wrap-anywhere">
      <TypographyP as="span" className="text-sm font-medium">
        {name}
      </TypographyP>
      {others.length > 0 ? (
        <TypographyMuted as="span">{` · ${others.join(" · ")}`}</TypographyMuted>
      ) : null}
    </span>
  );
}

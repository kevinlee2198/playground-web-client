import { TypographyMuted } from "@/components/ui/typography";
import { PlainAvatar, UserAvatar } from "@/components/ui/user-avatar";
import { Link } from "@/i18n/navigation";
import type { Translator } from "@/i18n/translator";
import { cn } from "@/lib/utils";
import { useTranslations } from "next-intl";
import type { PersonFragment } from "./person.generated";

interface PersonProps {
  person: PersonFragment;
  size?: "default" | "lg";
  className?: string;
}

export function personName({ name }: Pick<PersonFragment, "name">, t: Translator): string {
  return name ?? t("common.labels.athlete");
}

export function Person({ person, size = "default", className }: PersonProps) {
  const t = useTranslations();
  const { user } = person;
  const shownName = personName(person, t);

  if (!user) {
    return (
      <>
        <PlainAvatar size={size} />
        <TypographyMuted as="span" className={cn("truncate", className)}>
          {shownName}
        </TypographyMuted>
      </>
    );
  }
  return (
    <>
      <UserAvatar user={user} size={size} loading="lazy" />
      <Link
        href={`/user/${user.username}`}
        className={cn(
          "truncate rounded-sm text-sm text-foreground transition-colors hover:text-primary active:text-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
          className,
        )}
      >
        {shownName}
      </Link>
    </>
  );
}

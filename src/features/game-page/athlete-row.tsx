import { Person } from "@/components/playground/person";
import type { PersonFragment } from "@/components/playground/person.generated";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

interface AthleteRowProps {
  person: PersonFragment;
  isCurrentUser?: boolean;
  isSilent?: boolean;
  children?: ReactNode;
}

export function AthleteRow({
  person,
  isCurrentUser = false,
  isSilent = false,
  children,
}: AthleteRowProps) {
  const t = useTranslations();

  return (
    <div
      className={cn(
        "group/roster-row flex items-center gap-3 py-2.5 px-1",
        isCurrentUser && "bg-secondary rounded-md",
      )}
    >
      <Person person={person} />

      {isCurrentUser && (
        <Badge
          variant="secondary"
          aria-label={t("common.labels.you")}
          className="shrink-0"
        >
          {t("common.labels.you")}
        </Badge>
      )}
      {isSilent ? (
        <Badge variant="outline" className="shrink-0">
          {t("game.answers.lists.notAnswered")}
        </Badge>
      ) : null}

      <div className="ml-auto flex items-center gap-1 shrink-0">
        {person.user && (
          <ChevronRight
            className="size-3.5 text-muted-foreground [@media(hover:hover)]:hidden"
            aria-hidden="true"
          />
        )}
        {children}
      </div>
    </div>
  );
}

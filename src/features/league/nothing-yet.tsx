import { Empty, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { CalendarDays, Users } from "lucide-react";
import { useTranslations } from "next-intl";

interface NothingYetProps {
  missing: "games.none" | "games.noneComing" | "games.noneEarlier" | "teams.none";
}

export function NothingYet({ missing }: NothingYetProps) {
  const t = useTranslations("leagues");
  const Icon = missing === "teams.none" ? Users : CalendarDays;

  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Icon />
        </EmptyMedia>
        <EmptyTitle className="font-display font-semibold">{t(missing)}</EmptyTitle>
      </EmptyHeader>
    </Empty>
  );
}

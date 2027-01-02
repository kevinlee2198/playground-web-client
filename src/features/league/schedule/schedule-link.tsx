import { buttonVariants } from "@/components/ui/button-variants";
import { Link } from "@/i18n/navigation";
import { readFor } from "@/lib/graphql/read-for";
import { cn } from "@/lib/utils";
import { getTranslations } from "next-intl/server";
import { partInAddress } from "../shown-part";
import { ScheduleLinkDocument } from "./schedule-link.generated";

interface ScheduleLinkProps {
  leagueId: string;
  seasonId: string;
  divisionId?: string;
}

export async function ScheduleLink({ leagueId, seasonId, divisionId }: ScheduleLinkProps) {
  const read = await readFor(
    "person",
    ScheduleLinkDocument,
    { leagueId, seasonId },
    ({ league }) => league?.season,
  );
  if (read.kind !== "loaded") return null;

  const { divisions } = read.data;
  const shown = divisionId
    ? divisions.filter(({ id }) => id === divisionId)
    : [read.data, ...divisions];
  if (!shown.some(({ canPublishSchedule }) => canPublishSchedule)) return null;

  const t = await getTranslations("leagues.schedule");
  return (
    <Link
      href={`/league/${leagueId}/schedule?${partInAddress({ seasonId, divisionId })}`}
      className={cn(buttonVariants({ variant: "outline" }), "mb-6 min-h-11")}
    >
      {t("title")}
    </Link>
  );
}

import { PageLoadError } from "@/components/playground/page-load-error";
import { buttonVariants } from "@/components/ui/button-variants";
import { GameCardGrid } from "@/features/game/game-card-grid";
import { Link } from "@/i18n/navigation";
import { getTranslations } from "next-intl/server";
import { GroupDates } from "./group-dates";
import { groupGameLists } from "./group-game-lists";
import type { GroupPageQuery } from "./group-page.generated";
import { NoGames } from "./no-games";
import { loadGroupDates } from "./reads/load-group-dates";
import { loadGroupGames } from "./reads/load-group-games";

export interface GroupPartProps {
  group: NonNullable<GroupPageQuery["group"]>;
  headingId: string;
}

export async function NextPart({ group, headingId }: GroupPartProps) {
  const lists = groupGameLists(group);
  const [underWay, dates] = await Promise.all([
    loadGroupGames(lists.underWay),
    loadGroupDates(lists.dates),
  ]);
  if (underWay.kind !== "loaded" || dates.kind !== "loaded") {
    return <PageLoadError headingId={headingId} />;
  }

  const hasDates = dates.data.edges.length > 0;
  if (underWay.data.edges.length === 0 && !hasDates) {
    const t = await getTranslations();
    return (
      <NoGames title={t("profile.games.emptyTitle")}>
        {group.canUpdate ? (
          <Link href={`/game?group=${group.id}`} className={buttonVariants()}>
            {t("game.played.plan")}
          </Link>
        ) : null}
      </NoGames>
    );
  }

  return (
    <div className="space-y-6">
      {underWay.data.edges.length > 0 ? (
        <GameCardGrid edges={underWay.data.edges} showFollowing={false} />
      ) : null}
      {hasDates ? (
        <GroupDates list={lists.dates} firstPage={dates.data} sportOfGroup={group.sportType} />
      ) : null}
    </div>
  );
}

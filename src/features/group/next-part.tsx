import { PageLoadError } from "@/components/playground/page-load-error";
import { buttonVariants } from "@/components/ui/button-variants";
import { GameCardGrid } from "@/features/game/game-card-grid";
import { Link } from "@/i18n/navigation";
import { getTranslations } from "next-intl/server";
import { ComingGames } from "./coming-games";
import { groupGameLists } from "./group-game-lists";
import type { GroupPageQuery } from "./group-page.generated";
import { NoGames } from "./no-games";
import { loadGroupDates } from "./reads/load-group-dates";
import { loadGroupGames } from "./reads/load-group-games";
import { loadWeeklyGames } from "./reads/load-weekly-games";

export interface GroupPartProps {
  group: NonNullable<GroupPageQuery["group"]>;
  headingId: string;
}

export async function NextPart({ group, headingId }: GroupPartProps) {
  const lists = groupGameLists(group);
  const [underWay, dates, allWeeklyGames] = await Promise.all([
    loadGroupGames(lists.underWay),
    loadGroupDates(lists.dates),
    loadWeeklyGames({ groupId: group.id }),
  ]);
  if (
    underWay.kind !== "loaded" ||
    dates.kind !== "loaded" ||
    allWeeklyGames.kind !== "loaded"
  ) {
    return <PageLoadError headingId={headingId} />;
  }

  const weeklyGames = allWeeklyGames.data.edges
    .map(({ node }) => node)
    .filter(({ canAlwaysIn }) => canAlwaysIn);
  const hasDates = dates.data.edges.length > 0;
  if (underWay.data.edges.length === 0 && !hasDates && weeklyGames.length === 0) {
    const t = await getTranslations();
    return (
      <NoGames title={t("profile.games.emptyTitle")}>
        {group.canUpdate ? (
          <div className="flex flex-wrap justify-center gap-3">
            <Link href={`/group/${group.id}/weekly-game`} className={buttonVariants()}>
              {t("groups.weekly.one")}
            </Link>
            <Link
              href={`/game?group=${group.id}`}
              className={buttonVariants({ variant: "outline" })}
            >
              {t("game.played.plan")}
            </Link>
          </div>
        ) : null}
      </NoGames>
    );
  }

  return (
    <div className="space-y-6">
      {underWay.data.edges.length > 0 ? (
        <GameCardGrid edges={underWay.data.edges} showFollowing={false} />
      ) : null}
      <ComingGames
        list={lists.dates}
        firstPage={dates.data}
        sportOfGroup={group.sportType}
        weeklyGames={weeklyGames}
      />
    </div>
  );
}

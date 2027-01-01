import { PageLoadError } from "@/components/playground/page-load-error";
import { buttonVariants } from "@/components/ui/button-variants";
import { Link } from "@/i18n/navigation";
import { getTranslations } from "next-intl/server";
import { groupGameLists } from "./group-game-lists";
import { GroupResults } from "./group-results";
import type { GroupPartProps } from "./next-part";
import { NoGames } from "./no-games";
import { loadGroupGames } from "./reads/load-group-games";

export async function ResultsPart({ group, headingId }: GroupPartProps) {
  const lists = groupGameLists(group);
  const [today, earlier] = await Promise.all([
    loadGroupGames(lists.today),
    loadGroupGames(lists.earlier),
  ]);
  if (today.kind !== "loaded" || earlier.kind !== "loaded") {
    return <PageLoadError headingId={headingId} />;
  }

  const t = await getTranslations();
  const addPlayedGame = group.canAddGame ? (
    <Link
      href={`/game/played?group=${group.id}`}
      className={buttonVariants({ variant: "outline" })}
    >
      {t("game.played.add")}
    </Link>
  ) : null;

  const firstPage = {
    edges: [...today.data.edges, ...earlier.data.edges],
    pageInfo: earlier.data.pageInfo,
  };
  if (firstPage.edges.length === 0) {
    return <NoGames title={t("groups.noResults")}>{addPlayedGame}</NoGames>;
  }

  return (
    <div className="space-y-4">
      {addPlayedGame}
      <GroupResults list={lists.earlier} firstPage={firstPage} />
    </div>
  );
}

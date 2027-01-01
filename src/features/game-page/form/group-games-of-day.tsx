import { GameTime } from "@/features/game/game-time";
import { enteredNameOf } from "@/features/game/score/side-name";
import { totalOf } from "@/features/game/score/side-scores";
import type { GroupGameOfDayFragment } from "@/features/game-page/reads/group-games-of-day.generated";
import type { GroupToAddToFragment } from "@/features/game-page/reads/groups-to-add-to.generated";
import { readGroupGamesOfDay } from "@/features/game-page/reads/read-group-games-of-day";
import { useFirstPage } from "@/hooks/use-first-page";
import { Link } from "@/i18n/navigation";
import { isDateOnly } from "@/lib/game-date";
import { useTranslations } from "next-intl";
import { Consequence } from "./game-form-fields";

interface GroupGamesOfDayProps {
  group: GroupToAddToFragment;
  day: string;
}

export function GroupGamesOfDay({ group: { id, name, timezone }, day }: GroupGamesOfDayProps) {
  const t = useTranslations("game.played");
  const { firstPage } = useFirstPage((signal) =>
    readGroupGamesOfDay({ groupId: id, day, timezone }, signal),
  );
  const games = firstPage?.edges.map(({ node }) => node) ?? [];

  return (
    <>
      <Consequence>
        {games.length > 0 ? t("groupHasGames", { group: name, count: games.length }) : null}
      </Consequence>
      {games.length > 0 ? (
        <ul>
          {games.map((game) => (
            <li key={game.id}>
              <GameOfDay game={game} />
            </li>
          ))}
        </ul>
      ) : null}
    </>
  );
}

function GameOfDay({ game }: { game: GroupGameOfDayFragment }) {
  const t = useTranslations();
  const names = game.sides.flatMap((side) => enteredNameOf(side) ?? []);
  const totals = game.sides.flatMap(({ score }) => totalOf(score) ?? []);

  return (
    <Link
      href={`/game/${game.id}`}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex min-h-11 items-center rounded-sm text-sm text-muted-foreground underline underline-offset-2 hover:text-foreground [&_time~span]:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      <span className="min-w-0 wrap-anywhere">
        {isDateOnly(game) ? null : (
          <>
            <GameTime game={game} style="clock" />
            {" · "}
          </>
        )}
        {names.length === 2
          ? names.join(` ${t("profile.games.vs")} `)
          : t(`sports.${game.sportType}`)}
        {" · "}
        {totals.length === 2 ? totals.join("–") : t("game.scoreboard.noScoreRecorded")}
        <span className="sr-only"> {t("common.labels.opensInNewTab")}</span>
      </span>
    </Link>
  );
}

import { TypographyMuted } from "@/components/ui/typography";
import { GameTime } from "@/features/game/game-time";
import { GameStatus } from "@/graphql/enums.generated";
import { Link } from "@/i18n/navigation";
import { useTranslations } from "next-intl";
import type { ChangedGameFragment } from "./changed-games.generated";

interface ChangedGamesProps<TGame extends ChangedGameFragment> {
  games: TGame[];
  noteFor?: (game: TGame) => string | null;
}

export function ChangedGames<TGame extends ChangedGameFragment>({
  games,
  noteFor,
}: ChangedGamesProps<TGame>) {
  const t = useTranslations("game.status");
  if (games.length === 0) return null;

  return (
    <ul>
      {games.map((game) => {
        const note =
          game.gameStatus === GameStatus.CANCELLED ? t("CANCELLED") : noteFor?.(game);
        return (
          <li key={game.id}>
            <Link
              href={`/game/${game.id}`}
              className="flex min-h-11 items-center rounded-sm text-sm font-semibold underline-offset-4 touch-manipulation hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
            >
              <span>
                <GameTime game={game} style="short" />
                {note ? <TypographyMuted as="span">{` ${note}`}</TypographyMuted> : null}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

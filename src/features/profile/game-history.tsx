import type { ProfileGamesQuery } from "@/features/profile/profile-games.generated";
import { GameCard } from "@/features/game/game-card";
import { PageLoadError } from "@/components/playground/page-load-error";
import { buttonVariants } from "@/components/ui/button-variants";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { TypographyH2 } from "@/components/ui/typography";
import { Link } from "@/i18n/navigation";
import { Gamepad2 } from "lucide-react";
import { getTranslations } from "next-intl/server";

interface GameHistoryProps {
  games: ProfileGamesQuery["games"] | null;
  isOwnProfile?: boolean;
}

export async function GameHistory({ games, isOwnProfile = false }: GameHistoryProps) {
  const t = await getTranslations("profile.games");
  const tGame = await getTranslations("game");

  return (
    <section>
      <TypographyH2
        id="game-history-heading"
        className="mb-4 text-xl font-semibold"
      >
        {t("title")}
      </TypographyH2>

      {games === null ? (
        <PageLoadError headingId="game-history-heading" />
      ) : games.edges.length === 0 ? (
        <Empty className="border-none py-12">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Gamepad2 />
            </EmptyMedia>
            <EmptyTitle className="font-display font-semibold">
              {t("emptyTitle")}
            </EmptyTitle>
            <EmptyDescription>{t("emptyDescription")}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Link href="/games" className={buttonVariants()}>
              {tGame("actions.createPrompt")}
            </Link>
            {isOwnProfile ? (
              <Link href="/game/played" className={buttonVariants({ variant: "outline" })}>
                {tGame("played.add")}
              </Link>
            ) : null}
          </EmptyContent>
        </Empty>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            {games.edges.map((edge) => (
              <GameCard key={edge.node.id} game={edge.node} />
            ))}
          </div>

          {games.pageInfo.hasNextPage && (
            <div className="mt-6 flex justify-center">
              <Link
                href="/games"
                className={buttonVariants({ variant: "outline" })}
              >
                {t("viewAll")}
              </Link>
            </div>
          )}
        </>
      )}
    </section>
  );
}

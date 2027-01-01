import { personName } from "@/components/playground/person";
import { TypographyMuted } from "@/components/ui/typography";
import { isComing } from "@/features/game/answers/answerable-game";
import { isForfeit, resultSentence } from "@/features/game/score/result-words";
import { sideName } from "@/features/game/score/side-name";
import { totalOf } from "@/features/game/score/side-scores";
import { useFormatCountsAt } from "@/features/game/score/use-format-counts-at";
import { GameResultState } from "@/graphql/enums.generated";
import { formatGameDate } from "@/lib/game-date";
import { useFormatter, useNow, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import type {
  ResultNotificationFragment,
  ResultNotificationGameFragment,
  ResultNotificationScoreFragment,
} from "./result-notification.generated";

export type ResultNotificationEntry = Extract<ResultNotificationFragment, { game: unknown }>;

export function ResultNotificationBody({
  notification,
}: {
  notification: ResultNotificationEntry;
}) {
  const t = useTranslations();
  const tBody = useTranslations("notifications.templates.result.body");
  const format = useFormatter();
  const formatCountsAt = useFormatCountsAt();
  const now = useNow();

  const link = (chunks: ReactNode) => <strong className="font-semibold">{chunks}</strong>;

  function gameAndDate(game: ResultNotificationGameFragment | null) {
    return {
      hasGame: game ? "yes" : "no",
      sportType: game ? t(`sports.${game.sportType}`) : "",
      date: game ? formatGameDate(format, game, "short") : "",
      link,
    };
  }

  function scoreOf(game: ResultNotificationScoreFragment): string | null {
    const totals = game.sides.map(({ score }) => totalOf(score));
    if (totals.length === 0 || totals.includes(null)) return null;
    return game.sides
      .map((side, index) => `${sideName(side, game.participationType, t)} ${totals[index]}`)
      .join(", ");
  }

  switch (notification.__typename) {
    case "GameResultReportedNotification": {
      const { game, reporter } = notification;
      const waiting = game?.result?.waiting;
      const score = waiting ? scoreOf(game) : null;
      const time = waiting?.countsAt ? formatCountsAt(waiting.countsAt) : "";
      return tBody.rich("GameResultReportedNotification", {
        ...gameAndDate(game),
        asks: score ? "yes" : "no",
        score: score ?? "",
        hasTime: time ? "yes" : "no",
        time,
        name: personName(reporter, t),
      });
    }
    case "GameResultDisputedNotification": {
      const { game, disputedBy, note } = notification;
      return (
        <>
          {tBody.rich("GameResultDisputedNotification", {
            ...gameAndDate(game),
            name: personName(disputedBy, t),
          })}
          {note ? <Note>{note}</Note> : null}
        </>
      );
    }
    case "GameResultConfirmedNotification": {
      const { game, confirmedBy } = notification;
      const score = game?.result?.state === GameResultState.FINAL ? scoreOf(game) : null;
      return tBody.rich("GameResultConfirmedNotification", {
        ...gameAndDate(game),
        hasScore: score ? "yes" : "no",
        score: score ?? "",
        hasName: confirmedBy ? "yes" : "no",
        name: confirmedBy ? personName(confirmedBy, t) : "",
      });
    }
    case "GameResultReopenedNotification": {
      const { game, reopenedBy, reason } = notification;
      return (
        <>
          {tBody.rich("GameResultReopenedNotification", {
            ...gameAndDate(game),
            name: personName(reopenedBy, t),
            isAhead: game && isComing(game, now) ? "yes" : "no",
          })}
          <Note>{reason}</Note>
        </>
      );
    }
    case "GameForfeitedNotification": {
      const { game } = notification;
      const winner = game?.sides.find(({ id }) => id === game.winnerSide?.id);
      const outcome =
        game && isForfeit(game)
          ? resultSentence(
              game,
              winner ? sideName(winner, game.participationType, t) : null,
              t,
            )
          : null;
      return tBody.rich("GameForfeitedNotification", {
        ...gameAndDate(game),
        isForfeit: outcome ? "yes" : "no",
        outcome: outcome ?? "",
      });
    }
  }
}

function Note({ children }: { children: string }) {
  return (
    <TypographyMuted as="span" className="mt-1 line-clamp-3 whitespace-pre-line">
      {children}
    </TypographyMuted>
  );
}

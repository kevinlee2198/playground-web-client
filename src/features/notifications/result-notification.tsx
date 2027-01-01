import { personName } from "@/components/playground/person";
import { TypographyMuted } from "@/components/ui/typography";
import { isComing } from "@/features/game/answers/answerable-game";
import { isForfeit, resultSentence } from "@/features/game/score/result-words";
import { sideName } from "@/features/game/score/side-name";
import { totalOf } from "@/features/game/score/side-scores";
import { useFormatCountsAt } from "@/features/game/score/use-format-counts-at";
import { GameResultState } from "@/graphql/enums.generated";
import { useNow, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import type {
  ResultNotificationFragment,
  ResultNotificationScoreFragment,
} from "./result-notification.generated";

interface ResultNotificationBodyProps {
  notification: Extract<ResultNotificationFragment, { game: unknown }>;
  gameValues: {
    hasGame: string;
    sportType: string;
    date: string;
    link: (chunks: ReactNode) => ReactNode;
  };
}

export function ResultNotificationBody({
  notification,
  gameValues,
}: ResultNotificationBodyProps) {
  const t = useTranslations();
  const tBody = useTranslations("notifications.templates.result.body");
  const formatCountsAt = useFormatCountsAt();
  const now = useNow();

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
        ...gameValues,
        asks: score ? "yes" : "no",
        score: score ?? "",
        hasTime: time ? "yes" : "no",
        time,
        name: personName(reporter, t),
      });
    }
    case "GameResultDisputedNotification": {
      const { disputedBy, note } = notification;
      return (
        <>
          {tBody.rich("GameResultDisputedNotification", {
            ...gameValues,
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
        ...gameValues,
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
            ...gameValues,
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
        ...gameValues,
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

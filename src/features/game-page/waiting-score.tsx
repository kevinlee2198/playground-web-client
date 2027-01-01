"use client";

import type { GameDetailFragment } from "@/features/game/game-detail.generated";
import { sideName } from "@/features/game/score/side-name";
import { useFormatCountsAt } from "@/features/game/score/use-format-counts-at";
import { TypographyMuted } from "@/components/ui/typography";
import { useTranslations } from "next-intl";

export function WaitingScore({ game }: { game: GameDetailFragment }) {
  const t = useTranslations();
  const formatCountsAt = useFormatCountsAt();

  const waiting = game.result?.waiting;
  const senderSide = game.sides.find(({ id }) => id === waiting?.sentBy.id);
  const otherSide = game.sides.find(({ id }) => id !== waiting?.sentBy.id);
  if (!waiting || !senderSide || !otherSide) return null;

  const sender = sideName(senderSide, game.participationType, t);
  const other = sideName(otherSide, game.participationType, t);

  function sentence({ countsAt, isDisputed }: { countsAt: string | null; isDisputed: boolean }) {
    if (isDisputed) return t("game.result.disputed");
    if (!countsAt) return t("game.result.waiting", { sender, other });

    const time = formatCountsAt(countsAt);
    return time ? t("game.result.waitingUntil", { sender, other, time }) : null;
  }

  return (
    <TypographyMuted className="min-h-5 max-w-prose text-pretty wrap-anywhere">
      {sentence(waiting)}
    </TypographyMuted>
  );
}

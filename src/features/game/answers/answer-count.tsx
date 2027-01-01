import { TypographyMuted } from "@/components/ui/typography";
import { useTranslations } from "next-intl";

interface AnswerCountProps {
  count: { in: number; notAnswered?: number | null; cannot?: number | null };
  places?: number | null;
  waitingCount?: number;
  playing?: number | null;
  teamName?: string | null;
}

export function AnswerCount({
  count,
  places = null,
  waitingCount = 0,
  playing = null,
  teamName = null,
}: AnswerCountProps) {
  const t = useTranslations("game.answers.count");
  const waiting = waitingCount > 0 ? t("waiting", { count: waitingCount }) : null;

  function peopleIn() {
    if (teamName) return t("ofTeam", { team: teamName, count: count.in });
    if (places === null) return t("in", { count: count.in });
    if (count.in < places) return t("inOfPlaces", { count: count.in, places });
    const full = t(count.in === places ? "full" : "moreThanPlaces", { count: count.in, places });
    return waiting ? `${full}. ${waiting}` : full;
  }

  const isFull = places !== null && count.in >= places;
  const parts = [
    peopleIn(),
    isFull ? null : waiting,
    count.cannot ? t("cannot", { count: count.cannot }) : null,
    count.notAnswered ? t("notAnswered", { count: count.notAnswered }) : null,
    playing === null ? null : t("play", { count: playing }),
  ];

  return (
    <TypographyMuted className="tabular-nums wrap-anywhere">{parts.filter(Boolean).join(" · ")}</TypographyMuted>
  );
}

"use client";

import { useMoveOn } from "@/components/playground/arrival";
import { TypographyMuted } from "@/components/ui/typography";
import { changedCourt, changedValues } from "@/features/game-page/form/changed-values";
import { sportInput } from "@/features/game-page/form/sport-input";
import { GameStatus } from "@/graphql/enums.generated";
import type { UpdateGameSeriesInput } from "@/graphql/inputs.generated";
import { useChange } from "@/hooks/use-change";
import { formatDayOfGame } from "@/lib/game-date";
import { placeInputOf } from "@/lib/place";
import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";
import { changeWeeklyGame, createWeeklyGame } from "./actions";
import { EndWeeklyGame } from "./end-weekly-game";
import { filledInFrom } from "./filled-in";
import { newWeeklyGameInput } from "./new-weekly-game-input";
import { SkipDates } from "./skip-dates";
import { WeeklyGameForm, type WeeklyGameValues } from "./weekly-game-form";
import type { OpenedWeeklyGameFragment } from "./weekly-game-pages.generated";

function changedInput(
  seriesId: string,
  opened: WeeklyGameValues,
  values: WeeklyGameValues,
): UpdateGameSeriesInput | null {
  const changed = changedValues(opened, { ...values, name: values.name.trim() });
  if (Object.keys(changed).length === 0) return null;

  return {
    seriesId,
    name: changed.name === "" ? null : changed.name,
    startTime: changed.startTime,
    durationMinutes: changed.durationMinutes,
    places: changed.places,
    place: changed.place && placeInputOf(changed.place),
    court: changedCourt(changed, values.court),
    gameDefaults: changed.format && sportInput(values.sportType!, values.format, values.rules),
  };
}

interface ChangeWeeklyGameProps {
  groupId: string;
  weeklyGame: OpenedWeeklyGameFragment;
  today: string;
}

export function ChangeWeeklyGame({ groupId, weeklyGame, today }: ChangeWeeklyGameProps) {
  const moveOn = useMoveOn();
  const [isSaving, send] = useChange();
  const [requestId] = useState(() => crypto.randomUUID());
  const [isInputRefused, setIsInputRefused] = useState(false);
  const [isEdited, setIsEdited] = useState(false);
  const [opened] = useState(() => filledInFrom(weeklyGame, weeklyGame.lastDay ?? today));

  const openGroup = () => moveOn(`/group/${groupId}`);

  function change(values: WeeklyGameValues) {
    const input = changedInput(weeklyGame.id, opened, values);
    if (!input) return openGroup();
    send((owner) => changeWeeklyGame(owner, input), { worked: openGroup });
  }

  function replace(values: WeeklyGameValues) {
    setIsInputRefused(false);
    send(
      (owner) =>
        createWeeklyGame(owner, {
          requestId,
          groupId,
          ...newWeeklyGameInput(values),
          replaces: { seriesId: weeklyGame.id, lastDay: values.oldLastDay },
        }),
      { worked: openGroup, input: () => setIsInputRefused(true) },
    );
  }

  return (
    <div className="space-y-10">
      <WeeklyGameForm
        opened={opened}
        today={today}
        existing={weeklyGame}
        isSaving={isSaving}
        isInputRefused={isInputRefused}
        onEdit={() => {
          setIsInputRefused(false);
          setIsEdited(true);
        }}
        onSave={(values) => (values.hasOtherDays ? replace(values) : change(values))}
      >
        <TouchedGames games={weeklyGame.comingGames} today={today} />
      </WeeklyGameForm>
      <SkipDates weeklyGame={weeklyGame} today={today} />
      <EndWeeklyGame
        groupId={groupId}
        weeklyGame={weeklyGame}
        today={today}
        hasUnsavedChanges={isEdited}
      />
    </div>
  );
}

interface TouchedGamesProps {
  games: OpenedWeeklyGameFragment["comingGames"];
  today: string;
}

function TouchedGames({ games, today }: TouchedGamesProps) {
  const t = useTranslations("groups.weekly.change");
  const format = useFormatter();

  const scheduled = games.filter(({ gameStatus }) => gameStatus === GameStatus.SCHEDULED);

  function sentenceAbout(named: typeof games, sentence: "touches" | "leaves") {
    const days = named.map((game) => formatDayOfGame(format, game));
    return days.length > 0
      ? t(sentence, { count: days.length, games: format.list(days) })
      : null;
  }

  const sentences = [
    sentenceAbout(scheduled, "touches"),
    sentenceAbout(scheduled.filter(({ changedByHand }) => changedByHand), "leaves"),
    scheduled.some(({ localStart }) => localStart.startsWith(today)) ? t("todaysTime") : null,
  ]
    .filter(Boolean)
    .join(" ");
  return sentences ? <TypographyMuted className="text-pretty">{sentences}</TypographyMuted> : null;
}

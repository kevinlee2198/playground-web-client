"use client";

import { useRouter } from "@/i18n/navigation";
import { focusHeading } from "@/lib/focus-heading";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { flushSync } from "react-dom";
import { readScheduleDraft } from "../reads/read-schedule-draft";
import { ScheduleDraft } from "./schedule-draft";
import type { ScheduleDraftRowFragment } from "./schedule-draft.generated";
import { ScheduleForm, type ScheduleValues } from "./schedule-form";
import { distinctCourts, distinctTimes, scheduleSize } from "./schedule-size";

const FORM_ID = "schedule-form";
const DRAFT_ID = "schedule-draft";

interface ScheduleProps {
  leagueId: string;
  seasonId: string;
  divisionId?: string;
  teams: { id: string; name: string }[];
  today: string;
}

export function Schedule({ leagueId, seasonId, divisionId, teams, today }: ScheduleProps) {
  const t = useTranslations();
  const router = useRouter();
  const [opened, setOpened] = useState<ScheduleValues>(() => ({
    firstDate: today,
    startTimes: ["19:00"],
    place: null,
    courts: "",
    weeks: 10,
    skipDate: "",
    skipDates: [],
  }));
  const [games, setGames] = useState<ScheduleDraftRowFragment[] | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [failure, setFailure] = useState<"signIn" | "failed" | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  async function show(values: ScheduleValues) {
    const size = scheduleSize(teams.length, values);
    if (size.games > size.slots) {
      setProblem(t("leagues.schedule.tooFewSlots", { teams: teams.length, ...size }));
      return;
    }

    setProblem(null);
    setIsLoading(true);
    const { firstDate, startTimes, courts, weeks, skipDates } = values;
    const read = await readScheduleDraft({
      leagueId,
      seasonId,
      input: {
        divisionId,
        firstDate,
        startTimes: distinctTimes(startTimes),
        courts: distinctCourts(courts),
        weeks: weeks!,
        skipDates,
      },
    });
    setIsLoading(false);
    if (read.kind === "signIn" || read.kind === "failed") {
      setFailure(read.kind);
      return;
    }

    setFailure(null);
    if (read.kind === "loaded" && read.data.length > 0) {
      flushSync(() => {
        setOpened(values);
        setGames(read.data);
      });
      focusHeading(DRAFT_ID);
      return;
    }
    setProblem(
      t(read.kind === "loaded" ? "leagues.schedule.teamsChanged" : "common.outcomes.refused"),
    );
    router.refresh();
  }

  if (games) {
    return (
      <ScheduleDraft
        headingId={DRAFT_ID}
        games={games}
        teams={teams}
        onBack={() => {
          flushSync(() => setGames(null));
          focusHeading(FORM_ID);
        }}
      />
    );
  }

  return (
    <ScheduleForm
      id={FORM_ID}
      opened={opened}
      today={today}
      teamCount={teams.length}
      isLoading={isLoading}
      failure={failure}
      problem={problem}
      onEdit={() => {
        setFailure(null);
        setProblem(null);
      }}
      onShow={show}
    />
  );
}

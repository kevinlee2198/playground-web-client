"use client";

import { useFocusTitleWhenGone } from "@/hooks/use-focus-title-when-gone";
import { useRouter } from "@/i18n/navigation";
import { focusHeading } from "@/lib/focus-heading";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { flushSync } from "react-dom";
import { readScheduleDraft } from "../reads/read-schedule-draft";
import { ScheduleDraft, type ScheduleDraftProps } from "./schedule-draft";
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
  const partRef = useFocusTitleWhenGone();
  const [opened, setOpened] = useState<ScheduleValues>({
    firstDate: today,
    startTimes: ["19:00"],
    place: null,
    courts: "",
    weeks: 10,
    skipDates: [],
  });
  const [draft, setDraft] = useState<Pick<ScheduleDraftProps, "games" | "teams"> | null>(null);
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
    if (read.kind === "loaded" && read.data.games.length > 0) {
      flushSync(() => {
        setOpened(values);
        setDraft(read.data);
      });
      focusHeading(DRAFT_ID);
      return;
    }
    setProblem(
      t(read.kind === "loaded" ? "leagues.schedule.teamsChanged" : "common.outcomes.refused"),
    );
    router.refresh();
  }

  return (
    <div ref={partRef}>
      {draft ? (
        <ScheduleDraft
          headingId={DRAFT_ID}
          leagueId={leagueId}
          seasonId={seasonId}
          divisionId={divisionId}
          place={opened.place}
          {...draft}
          onBack={() => {
            flushSync(() => setDraft(null));
            focusHeading(FORM_ID);
          }}
        />
      ) : (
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
      )}
    </div>
  );
}

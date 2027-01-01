"use client";

import { NameDialog } from "@/components/playground/name-dialog";
import { PageMenu } from "@/components/playground/page-menu";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { LeaveQuestion } from "@/features/membership/leave-question";
import { useChange } from "@/hooks/use-change";
import { CalendarPlus, ClipboardList, LogOut, Pencil } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { updateLeague, updateSeason } from "./actions";
import type { LeaguePageQuery } from "./league-page.generated";
import { NewSeasonDialog } from "./new-season";
import { NumbersDialog } from "./numbers-dialog";

interface LeagueActionsProps {
  league: Pick<
    NonNullable<LeaguePageQuery["league"]>,
    "id" | "name" | "statEntryMode" | "viewerMember" | "canLeave" | "canUpdate"
  >;
  season?: { id: string; name: string; canUpdate: boolean };
}

export function LeagueActions({ league, season }: LeagueActionsProps) {
  const t = useTranslations();
  const change = useChange();
  const [asked, setAsked] = useState<
    "newSeason" | "renameLeague" | "numbers" | "renameSeason" | "leave" | null
  >(null);
  const stopAsking = () => setAsked(null);
  const menuRef = useRef<HTMLButtonElement>(null);
  const menu = () => menuRef.current;
  const canGoOn =
    asked === "leave" || (asked === "renameSeason" ? season?.canUpdate : league.canUpdate);
  if (asked && !canGoOn) stopAsking();

  return (
    <>
      <PageMenu ref={menuRef}>
        {league.canUpdate ? (
          <>
            <DropdownMenuItem onClick={() => setAsked("newSeason")}>
              <CalendarPlus aria-hidden="true" />
              {t("leagues.newSeason")}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => setAsked("renameLeague")}>
              <Pencil aria-hidden="true" />
              {t("leagues.rename")}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => setAsked("numbers")}>
              <ClipboardList aria-hidden="true" />
              {t("leagues.numbers.title")}
            </DropdownMenuItem>
          </>
        ) : null}
        {season?.canUpdate ? (
          <DropdownMenuItem onClick={() => setAsked("renameSeason")}>
            <Pencil aria-hidden="true" />
            {t("leagues.renameSeason")}
          </DropdownMenuItem>
        ) : null}
        {league.viewerMember ? (
          <DropdownMenuItem variant="destructive" onClick={() => setAsked("leave")}>
            <LogOut aria-hidden="true" />
            {t("leagues.leave.action")}
          </DropdownMenuItem>
        ) : null}
      </PageMenu>

      <NewSeasonDialog
        leagueId={league.id}
        open={asked === "newSeason"}
        onClose={stopAsking}
        finalFocus={menu}
      />

      <NameDialog
        open={asked === "renameLeague"}
        title={t("leagues.rename")}
        change={change}
        name={league.name}
        submitLabel={t("common.actions.save")}
        save={(owner, name) => updateLeague(owner, { leagueId: league.id, name })}
        onClose={stopAsking}
        finalFocus={menu}
      />

      <NumbersDialog
        open={asked === "numbers"}
        leagueId={league.id}
        mode={league.statEntryMode}
        change={change}
        onClose={stopAsking}
        finalFocus={menu}
      />

      {season ? (
        <NameDialog
          open={asked === "renameSeason"}
          title={t("leagues.renameSeason")}
          change={change}
          name={season.name}
          submitLabel={t("common.actions.save")}
          save={(owner, name) => updateSeason(owner, { seasonId: season.id, name })}
          onClose={stopAsking}
          finalFocus={menu}
        />
      ) : null}

      <LeaveQuestion
        of={{ leagueId: league.id }}
        canLeave={league.canLeave}
        canClose={false}
        open={asked === "leave"}
        onClose={stopAsking}
        finalFocus={menu}
      />
    </>
  );
}

"use client";

import { ChangeQuestion } from "@/components/playground/change-question";
import { NameDialog } from "@/components/playground/name-dialog";
import { pagePanelId } from "@/components/playground/page-tabs";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { useChange } from "@/hooks/use-change";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { addTeams, copyTeams, removeTeam, updateTeam } from "./actions";
import { NamesDialog } from "./names-dialog";
import { NothingYet } from "./nothing-yet";
import type { SeasonTeamFragment } from "./season-teams.generated";
import { teamMenuId, TeamRow } from "./team-row";

export interface SeasonTeamsProps {
  leagueId: string;
  season: { id: string; canAddTeams: boolean };
  copyFrom?: { id: string; name: string };
  teams: SeasonTeamFragment[];
}

export function SeasonTeams({ leagueId, season, copyFrom, teams }: SeasonTeamsProps) {
  const t = useTranslations();
  const change = useChange();
  const [isSaving, send] = change;
  const [asked, setAsked] = useState<"add" | "copy" | "rename" | "remove" | null>(null);
  const copyRef = useRef<HTMLButtonElement>(null);
  const [chosen, setChosen] = useState({ id: "", name: "" });
  const stopAsking = () => setAsked(null);
  const menuOrTeams = () =>
    document.getElementById(teamMenuId(chosen.id)) ?? document.getElementById(pagePanelId("teams"));

  const canGoOn =
    asked === "add" || asked === "copy"
      ? season.canAddTeams
      : teams.some(({ id }) => id === chosen.id);
  if (asked && !canGoOn) stopAsking();

  function ask(question: "rename" | "remove", { id, name }: SeasonTeamFragment) {
    setChosen({ id, name });
    setAsked(question);
  }

  function copy(fromSeasonId: string) {
    send((owner) => copyTeams(owner, { fromSeasonId, toSeasonId: season.id }), {
      worked: ({ teams: copied }) => {
        stopAsking();
        if (copied.length === 0) toast.add({ title: t("leagues.teams.nothingToCopy") });
      },
    });
  }

  return (
    <div className="space-y-4">
      {teams.length > 0 ? (
        <ul className="grid gap-2 sm:grid-cols-2">
          {teams.map((team) => (
            <TeamRow
              key={team.id}
              leagueId={leagueId}
              team={team}
              isSaving={isSaving}
              onRename={() => ask("rename", team)}
              onRemove={() => ask("remove", team)}
            />
          ))}
        </ul>
      ) : (
        <NothingYet missing="teams.none" />
      )}

      {season.canAddTeams ? (
        <div className="flex flex-wrap gap-2">
          <Button className="min-h-11" onClick={() => setAsked("add")}>
            {t("leagues.teams.add")}
          </Button>
          {copyFrom ? (
            <Button
              ref={copyRef}
              variant="outline"
              className="h-auto min-h-11 max-w-full shrink py-2 whitespace-normal wrap-anywhere"
              onClick={() => setAsked("copy")}
            >
              {t("leagues.teams.copy", { season: copyFrom.name })}
            </Button>
          ) : null}
        </div>
      ) : null}

      <NamesDialog
        open={asked === "add"}
        title={t("leagues.teams.add")}
        description={t("leagues.names.onePerLine")}
        submitLabel={t("leagues.teams.add")}
        namesThere={teams.map(({ name }) => name)}
        add={(owner, names) => addTeams(owner, { seasonId: season.id }, names)}
        onClose={stopAsking}
      />

      {copyFrom ? (
        <ChangeQuestion
          open={asked === "copy"}
          onOpenChange={stopAsking}
          title={t("leagues.teams.copy", { season: copyFrom.name })}
          description={t("leagues.teams.copyDescription")}
          confirmLabel={t("leagues.teams.copyAction")}
          onConfirm={() => copy(copyFrom.id)}
          isSending={isSaving}
          finalFocus={() => copyRef.current}
        />
      ) : null}

      <NameDialog
        open={asked === "rename"}
        title={t("membership.changeName")}
        change={change}
        name={chosen.name}
        submitLabel={t("common.actions.save")}
        save={(owner, name) => updateTeam(owner, { teamId: chosen.id, name })}
        onClose={stopAsking}
        finalFocus={menuOrTeams}
      />

      <ChangeQuestion
        open={asked === "remove"}
        onOpenChange={stopAsking}
        title={t("membership.remove.title", { name: chosen.name })}
        description={t("leagues.teams.removeDescription")}
        confirmLabel={t("common.actions.remove")}
        confirmVariant="destructive"
        onConfirm={() => send((owner) => removeTeam(owner, chosen.id), { worked: stopAsking })}
        isSending={isSaving}
        finalFocus={menuOrTeams}
      />
    </div>
  );
}

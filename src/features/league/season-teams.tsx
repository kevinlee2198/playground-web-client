"use client";

import { ChangeQuestion } from "@/components/playground/change-question";
import { NameDialog } from "@/components/playground/name-dialog";
import { pagePanelId } from "@/components/playground/page-tabs";
import { RowMenu } from "@/components/playground/row-menu";
import { Button } from "@/components/ui/button";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { toast } from "@/components/ui/toast";
import { TypographyMuted } from "@/components/ui/typography";
import { useChange } from "@/hooks/use-change";
import { useRouter } from "@/i18n/navigation";
import { isFocusLost } from "@/lib/focused-control";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import {
  addDivisions,
  addTeams,
  copyTeams,
  removeDivision,
  removeTeam,
  renameDivision,
  updateTeam,
} from "./actions";
import { DivisionTeams } from "./division-teams";
import type { LeaguePageQuery } from "./league-page.generated";
import { NamesDialog } from "./names-dialog";
import { NothingYet } from "./nothing-yet";
import type { SeasonTeamFragment } from "./season-teams.generated";
import { TeamRow } from "./team-row";

type Season = NonNullable<LeaguePageQuery["league"]>["seasons"]["edges"][number]["node"];

export interface SeasonTeamsProps {
  leagueId: string;
  season: Season;
  copyFrom?: { id: string; name: string };
  teams: SeasonTeamFragment[];
}

interface Chosen {
  kind: "season" | "division" | "team";
  id: string;
  name: string;
}

function menuIdOf(id: string) {
  return `season-teams-menu-${id}`;
}

export function SeasonTeams({ leagueId, season, copyFrom, teams }: SeasonTeamsProps) {
  const t = useTranslations();
  const change = useChange();
  const [isSaving, send] = change;
  const [asked, setAsked] = useState<
    "add" | "copy" | "divide" | "rename" | "remove" | null
  >(null);
  const copyRef = useRef<HTMLButtonElement>(null);
  const router = useRouter();
  const wholeSeason: Chosen = { kind: "season", id: season.id, name: season.name };
  const [chosen, setChosen] = useState(wholeSeason);
  const stopAsking = () => setAsked(null);
  const menuOrTeams = () =>
    document.getElementById(menuIdOf(chosen.id)) ?? document.getElementById(pagePanelId("teams"));

  const { divisions } = season;
  const teamsIn = (divisionId: string) => teams.filter(({ division }) => division?.id === divisionId);
  const otherTeams = teams.filter(
    ({ division }) => !divisions.some(({ id }) => id === division?.id),
  );

  const isChosenThere = {
    season: true,
    division: divisions.some(({ id }) => id === chosen.id),
    team: teams.some(({ id }) => id === chosen.id),
  }[chosen.kind];
  const canGoOn =
    isChosenThere &&
    {
      add: season.canAddTeams,
      copy: season.canAddTeams,
      divide: season.canUpdate,
      rename: true,
      remove: true,
    }[asked ?? "remove"];
  if (asked && !canGoOn) stopAsking();

  useEffect(() => {
    if (!isSaving && isFocusLost()) document.getElementById(menuIdOf(chosen.id))?.focus();
  }, [isSaving, chosen.id]);

  function ask(question: typeof asked, about: Chosen = wholeSeason) {
    setChosen(about);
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

  function move(team: Chosen, divisionId: string | null) {
    setChosen(team);
    send((owner) => updateTeam(owner, { teamId: team.id, divisionId }), {
      input: () => {
        toast.add({ title: t("common.outcomes.refused"), type: "error" });
        router.refresh();
      },
    });
  }

  function remove() {
    if (chosen.kind === "team") {
      send((owner) => removeTeam(owner, chosen.id), { worked: stopAsking });
    } else {
      send((owner) => removeDivision(owner, chosen.id), { worked: stopAsking });
    }
  }

  function listOf(shown: SeasonTeamFragment[]) {
    return (
      <ul className="grid gap-2 sm:grid-cols-2">
        {shown.map((team) => {
          const one: Chosen = { kind: "team", id: team.id, name: team.name };
          return (
            <TeamRow
              key={team.id}
              leagueId={leagueId}
              team={team}
              divisions={divisions}
              menuId={menuIdOf(team.id)}
              isSaving={isSaving}
              onRename={() => ask("rename", one)}
              onMove={(divisionId) => move(one, divisionId)}
              onRemove={() => ask("remove", one)}
            />
          );
        })}
      </ul>
    );
  }

  const isSplit = divisions.length > 0;
  const addTitle =
    chosen.kind === "division"
      ? t("leagues.divisions.addTeams", { division: chosen.name })
      : t("leagues.teams.add");
  const divideTitle = t(isSplit ? "leagues.divisions.add" : "leagues.divisions.split");

  return (
    <div className="space-y-4">
      {divisions.map(({ id, name, canDelete }) => {
        const division: Chosen = { kind: "division", id, name };
        const shown = teamsIn(id);
        return (
          <DivisionTeams
            key={id}
            name={name}
            menu={
              season.canUpdate || canDelete ? (
                <RowMenu id={menuIdOf(id)} name={name} disabled={isSaving}>
                  {season.canUpdate ? (
                    <DropdownMenuItem onClick={() => ask("rename", division)}>
                      {t("membership.changeName")}
                    </DropdownMenuItem>
                  ) : null}
                  {canDelete ? (
                    <DropdownMenuItem
                      variant="destructive"
                      onClick={() => ask("remove", division)}
                    >
                      {t("common.actions.remove")}
                    </DropdownMenuItem>
                  ) : null}
                </RowMenu>
              ) : null
            }
          >
            {shown.length > 0 ? (
              listOf(shown)
            ) : (
              <TypographyMuted>{t("leagues.teams.none")}</TypographyMuted>
            )}
            {season.canAddTeams ? (
              <Button
                variant="outline"
                className="min-h-11"
                aria-label={t("leagues.divisions.addTeams", { division: name })}
                onClick={() => ask("add", division)}
              >
                {t("leagues.teams.add")}
              </Button>
            ) : null}
          </DivisionTeams>
        );
      })}

      {isSplit && otherTeams.length > 0 ? (
        <DivisionTeams name={t("leagues.divisions.otherTeams")}>{listOf(otherTeams)}</DivisionTeams>
      ) : null}
      {!isSplit && teams.length > 0 ? listOf(teams) : null}
      {!isSplit && teams.length === 0 ? <NothingYet missing="teams.none" /> : null}

      {season.canAddTeams && (!isSplit || copyFrom) ? (
        <div className="flex flex-wrap gap-2">
          {isSplit ? null : (
            <Button className="min-h-11" onClick={() => ask("add")}>
              {t("leagues.teams.add")}
            </Button>
          )}
          {copyFrom ? (
            <Button
              ref={copyRef}
              variant="outline"
              className="h-auto min-h-11 max-w-full shrink py-2 whitespace-normal wrap-anywhere"
              onClick={() => ask("copy")}
            >
              {t("leagues.teams.copy", { season: copyFrom.name })}
            </Button>
          ) : null}
        </div>
      ) : null}

      {season.canUpdate ? (
        <Button
          variant="ghost"
          className="min-h-11 text-muted-foreground"
          onClick={() => ask("divide")}
        >
          {divideTitle}
        </Button>
      ) : null}

      <NamesDialog
        open={asked === "add"}
        title={addTitle}
        description={t("leagues.names.onePerLine")}
        submitLabel={t("leagues.teams.add")}
        namesThere={(chosen.kind === "division" ? teamsIn(chosen.id) : teams).map(
          ({ name }) => name,
        )}
        add={(owner, names) =>
          addTeams(
            owner,
            {
              seasonId: season.id,
              ...(chosen.kind === "division" ? { divisionId: chosen.id } : null),
            },
            names,
          )
        }
        onClose={stopAsking}
      />

      <NamesDialog
        open={asked === "divide"}
        title={divideTitle}
        description={t("leagues.names.onePerLine")}
        submitLabel={divideTitle}
        namesThere={divisions.map(({ name }) => name)}
        add={(owner, names) => addDivisions(owner, season.id, names)}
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
        save={(owner, name) =>
          chosen.kind === "team"
            ? updateTeam(owner, { teamId: chosen.id, name })
            : renameDivision(owner, chosen.id, name)
        }
        onClose={stopAsking}
        finalFocus={menuOrTeams}
      />

      <ChangeQuestion
        open={asked === "remove"}
        onOpenChange={stopAsking}
        title={t("membership.remove.title", { name: chosen.name })}
        description={t(
          chosen.kind === "team"
            ? "leagues.teams.removeDescription"
            : "leagues.divisions.removeDescription",
        )}
        confirmLabel={t("common.actions.remove")}
        confirmVariant="destructive"
        onConfirm={remove}
        isSending={isSaving}
        finalFocus={menuOrTeams}
      />
    </div>
  );
}

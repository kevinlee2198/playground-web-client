"use client";

import { ChangeQuestion } from "@/components/playground/change-question";
import { NameDialog } from "@/components/playground/name-dialog";
import { pagePanelId } from "@/components/playground/page-tabs";
import { Button } from "@/components/ui/button";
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
import { DivisionSection } from "./division-section";
import { EditMenu } from "./edit-menu";
import type { LeaguePageQuery, OwnTeamFragment } from "./league-page.generated";
import { NamesDialog } from "./names-dialog";
import { NothingYet } from "./nothing-yet";
import { ownDivisionsFirst } from "./own-divisions-first";
import type { SeasonTeamFragment } from "./season-teams.generated";
import { TeamRow } from "./team-row";

type Season = NonNullable<LeaguePageQuery["league"]>["seasons"]["edges"][number]["node"];

export interface SeasonTeamsProps {
  leagueId: string;
  season: Season;
  copyFrom?: { id: string; name: string };
  divisionId?: string;
  ownTeams: OwnTeamFragment[];
  teams: SeasonTeamFragment[];
}

interface Chosen {
  kind: "season" | "division" | "team";
  id: string;
  name: string;
}

function menuIdOf({ kind, id }: Chosen) {
  return `${kind}-menu-${id}`;
}

export function SeasonTeams({
  leagueId,
  season,
  copyFrom,
  divisionId,
  ownTeams,
  teams,
}: SeasonTeamsProps) {
  const t = useTranslations();
  const change = useChange();
  const [isSaving, send] = change;
  const [asked, setAsked] = useState<
    "add" | "copy" | "divide" | "rename" | "remove" | "lost" | null
  >(null);
  const copyRef = useRef<HTMLButtonElement>(null);
  const router = useRouter();
  const wholeSeason: Chosen = { kind: "season", id: season.id, name: season.name };
  const [chosen, setChosen] = useState(wholeSeason);
  const stopAsking = () => setAsked(null);
  const chosenMenuId = menuIdOf(chosen);
  const menuOrTeams = () =>
    document.getElementById(chosenMenuId) ?? document.getElementById(pagePanelId("teams"));

  const { divisions } = season;
  const isWholeSeason = !divisionId;
  const shownDivisions = isWholeSeason
    ? ownDivisionsFirst(divisions, ({ id }) => id, ownTeams)
    : divisions.filter(({ id }) => id === divisionId);
  const teamsIn = (divisionId: string) => teams.filter(({ division }) => division?.id === divisionId);
  const otherTeams = teams.filter(
    ({ division }) => !divisions.some(({ id }) => id === division?.id),
  );

  const chosenNow = (chosen.kind === "team" ? teams : divisions).find(({ id }) => id === chosen.id);
  const isChosenGone = chosen.kind !== "season" && !chosenNow;
  const mayNoLonger =
    ((asked === "add" || asked === "copy") && !season.canAddTeams) ||
    (asked === "divide" && !season.canAddDivisions) ||
    (asked === "remove" && !chosenNow?.canDelete);
  if (asked && asked !== "lost" && (isChosenGone || mayNoLonger)) {
    setAsked(asked === "add" && !mayNoLonger ? "lost" : null);
  }

  const isAboutSeason = chosen.kind === "season";
  useEffect(() => {
    if (isSaving || isAboutSeason || !isFocusLost()) return;
    const menu = document.getElementById(chosenMenuId);
    (menu ?? document.getElementById(pagePanelId("teams")))?.focus();
  }, [isSaving, isAboutSeason, chosenMenuId]);

  useEffect(() => {
    if (asked !== "lost") return;
    toast.add({ title: t("common.outcomes.refused"), type: "error" });
  }, [asked, t]);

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
          const thisTeam: Chosen = { kind: "team", id: team.id, name: team.name };
          return (
            <TeamRow
              key={team.id}
              leagueId={leagueId}
              team={team}
              divisions={divisions}
              menuId={menuIdOf(thisTeam)}
              isSaving={isSaving}
              onRename={() => ask("rename", thisTeam)}
              onMove={(divisionId) => move(thisTeam, divisionId)}
              onRemove={() => ask("remove", thisTeam)}
            />
          );
        })}
      </ul>
    );
  }

  const isSplit = divisions.length > 0;
  const chosenDivision = chosen.kind === "division" ? chosen : null;
  const divideTitle = t(isSplit ? "leagues.divisions.add" : "leagues.divisions.split");

  return (
    <div className="space-y-4">
      {shownDivisions.map(({ id, name, canDelete }) => {
        const division: Chosen = { kind: "division", id, name };
        const shown = teamsIn(id);
        return (
          <DivisionSection
            key={id}
            name={name}
            menu={
              <EditMenu
                id={menuIdOf(division)}
                name={name}
                isSaving={isSaving}
                canRename={season.canUpdate}
                canRemove={canDelete}
                onRename={() => ask("rename", division)}
                onRemove={() => ask("remove", division)}
              />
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
          </DivisionSection>
        );
      })}

      {isSplit && isWholeSeason && otherTeams.length > 0 ? (
        <DivisionSection name={t("leagues.divisions.otherTeams")}>
          {listOf(otherTeams)}
        </DivisionSection>
      ) : null}
      {!isSplit && teams.length > 0 ? listOf(teams) : null}
      {!isSplit && teams.length === 0 ? <NothingYet missing="teams.none" /> : null}

      {season.canAddTeams && isWholeSeason && (!isSplit || copyFrom) ? (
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

      {season.canAddDivisions && isWholeSeason ? (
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
        title={
          chosenDivision
            ? t("leagues.divisions.addTeams", { division: chosenDivision.name })
            : t("leagues.teams.add")
        }
        description={t("leagues.names.onePerLine")}
        submitLabel={t("leagues.teams.add")}
        namesThere={(chosenDivision ? teamsIn(chosenDivision.id) : teams).map(({ name }) => name)}
        add={(owner, names) =>
          addTeams(owner, { seasonId: season.id, divisionId: chosenDivision?.id }, names)
        }
        onClose={stopAsking}
        finalFocus={() => (isChosenGone ? document.getElementById(pagePanelId("teams")) : null)}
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

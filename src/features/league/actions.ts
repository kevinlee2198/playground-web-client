"use server";

import type {
  CreateLeagueInput,
  CreateLeagueTeamInput,
  CreateSeasonInput,
  PublishScheduleInput,
  UpdateLeagueInput,
  UpdateLeagueTeamInput,
  UpdateSeasonInput,
} from "@/graphql/inputs.generated";
import { change, type ChangeError, type Outcome, type Owner } from "@/lib/graphql/change";
import { refresh } from "next/cache";
import {
  CopyTeamsDocument,
  CreateDivisionDocument,
  CreateLeagueDocument,
  CreateSeasonDocument,
  CreateTeamDocument,
  PublishScheduleDocument,
  RemoveDivisionDocument,
  RemoveTeamDocument,
  RenameDivisionDocument,
  UpdateLeagueDocument,
  UpdateSeasonDocument,
  UpdateTeamDocument,
  type CopyTeamsMutationVariables,
} from "./actions.generated";

export interface NewName {
  name: string;
  requestId: string;
}

async function refreshAfter<TOutcome extends { kind: string }>(
  sent: Promise<TOutcome>,
): Promise<TOutcome> {
  const outcome = await sent;
  if (outcome.kind === "worked") refresh();
  return outcome;
}

function isAboutOneName(outcome: Outcome<unknown, ChangeError>): boolean {
  if (outcome.kind === "refused") return outcome.error.__typename === "InputError";
  return outcome.kind === "failed";
}

async function addEach<TError extends ChangeError>(
  names: NewName[],
  add: (one: NewName) => Promise<Outcome<unknown, TError>>,
): Promise<Outcome<{ notAdded: string[] }, TError>> {
  const notAdded: string[] = [];
  let problem: Exclude<Outcome<never, TError>, { kind: "worked" }> | null = null;

  for (const one of names) {
    const outcome = await add(one);
    if (outcome.kind === "worked") continue;
    if (!isAboutOneName(outcome)) return outcome;
    problem = outcome;
    notAdded.push(one.name);
  }

  if (problem?.kind === "failed" && notAdded.length === names.length) return problem;
  refresh();
  if (problem && notAdded.length === names.length) return problem;
  return { kind: "worked", data: { notAdded } };
}

export async function createLeague(owner: Owner, input: CreateLeagueInput) {
  return refreshAfter(change(owner, CreateLeagueDocument, { input }));
}

export async function updateLeague(owner: Owner, input: UpdateLeagueInput) {
  return refreshAfter(change(owner, UpdateLeagueDocument, { input }));
}

export async function createSeason(owner: Owner, input: CreateSeasonInput) {
  return refreshAfter(change(owner, CreateSeasonDocument, { input }));
}

export async function updateSeason(owner: Owner, input: UpdateSeasonInput) {
  return refreshAfter(change(owner, UpdateSeasonDocument, { input }));
}

export async function addTeams(
  owner: Owner,
  place: Pick<CreateLeagueTeamInput, "seasonId" | "divisionId">,
  names: NewName[],
) {
  return addEach(names, (one) => change(owner, CreateTeamDocument, { input: { ...place, ...one } }));
}

export async function copyTeams(owner: Owner, seasons: CopyTeamsMutationVariables) {
  return refreshAfter(change(owner, CopyTeamsDocument, seasons));
}

export async function addDivisions(owner: Owner, seasonId: string, names: NewName[]) {
  return addEach(names, (one) =>
    change(owner, CreateDivisionDocument, { input: { seasonId, ...one } }),
  );
}

export async function renameDivision(owner: Owner, divisionId: string, name: string) {
  return refreshAfter(change(owner, RenameDivisionDocument, { input: { divisionId, name } }));
}

export async function removeDivision(owner: Owner, divisionId: string) {
  return refreshAfter(change(owner, RemoveDivisionDocument, { divisionId }));
}

export async function publishSchedule(owner: Owner, input: PublishScheduleInput) {
  return refreshAfter(change(owner, PublishScheduleDocument, { input }));
}

export async function updateTeam(owner: Owner, input: UpdateLeagueTeamInput) {
  return refreshAfter(change(owner, UpdateTeamDocument, { input }));
}

export async function removeTeam(owner: Owner, teamId: string) {
  return refreshAfter(change(owner, RemoveTeamDocument, { teamId }));
}

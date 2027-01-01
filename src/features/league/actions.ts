"use server";

import type {
  CreateLeagueInput,
  CreateLeagueTeamInput,
  CreateSeasonInput,
  UpdateLeagueInput,
  UpdateLeagueTeamInput,
  UpdateSeasonInput,
} from "@/graphql/inputs.generated";
import { change, type ChangeError, type Outcome, type Owner } from "@/lib/graphql/change";
import { refresh } from "next/cache";
import {
  CreateLeagueDocument,
  CreateSeasonDocument,
  CreateTeamDocument,
  RemoveTeamDocument,
  UpdateLeagueDocument,
  UpdateSeasonDocument,
  UpdateTeamDocument,
} from "./actions.generated";

export interface NewName {
  name: string;
  requestId: string;
}

async function shown<TOutcome extends { kind: string }>(sent: Promise<TOutcome>) {
  const outcome = await sent;
  if (outcome.kind === "worked") refresh();
  return outcome;
}

async function addEach<TError extends ChangeError>(
  names: NewName[],
  add: (one: NewName) => Promise<Outcome<unknown, TError>>,
): Promise<Outcome<{ notAdded: string[] }, TError>> {
  const notAdded: string[] = [];
  let problem: Exclude<Outcome<never, TError>, { kind: "worked" }> | null = null;
  let isOver = false;

  for (const one of names) {
    const outcome: Outcome<unknown, TError> = isOver && problem ? problem : await add(one);
    if (outcome.kind === "worked") continue;
    problem = outcome;
    notAdded.push(one.name);
    isOver =
      outcome.kind === "refused"
        ? outcome.error.__typename !== "InputError"
        : outcome.kind !== "failed";
  }

  if (problem && notAdded.length === names.length) return problem;
  refresh();
  return { kind: "worked", data: { notAdded } };
}

export async function createLeague(owner: Owner, input: CreateLeagueInput) {
  return shown(change(owner, CreateLeagueDocument, { input }));
}

export async function updateLeague(owner: Owner, input: UpdateLeagueInput) {
  return shown(change(owner, UpdateLeagueDocument, { input }));
}

export async function createSeason(owner: Owner, input: CreateSeasonInput) {
  return shown(change(owner, CreateSeasonDocument, { input }));
}

export async function updateSeason(owner: Owner, input: UpdateSeasonInput) {
  return shown(change(owner, UpdateSeasonDocument, { input }));
}

export async function addTeams(
  owner: Owner,
  place: Pick<CreateLeagueTeamInput, "seasonId">,
  names: NewName[],
) {
  return addEach(names, (one) => change(owner, CreateTeamDocument, { input: { ...place, ...one } }));
}

export async function updateTeam(owner: Owner, input: UpdateLeagueTeamInput) {
  return shown(change(owner, UpdateTeamDocument, { input }));
}

export async function removeTeam(owner: Owner, teamId: string) {
  return shown(change(owner, RemoveTeamDocument, { teamId }));
}

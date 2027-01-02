import { refresh } from "next/cache";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/graphql/access-token", () => import("../../helpers/accepted-token"));
vi.mock("@/lib/env", () => ({ env: { API_SERVER_URL: "http://backend" } }));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));

import {
  addDivisions,
  addTeams,
  copyTeams,
  createLeague,
  createSeason,
  publishSchedule,
  removeDivision,
  removeTeam,
  renameDivision,
  updateLeague,
  updateSeason,
  updateTeam,
} from "@/features/league/actions";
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
} from "@/features/league/actions.generated";
import type { CreateLeagueInput } from "@/graphql/inputs.generated";
import { answerEachWith, describeChange, sentRequests, stubBackend } from "../../helpers/game-action";

stubBackend();

const newLeague: CreateLeagueInput = {
  requestId: "request-1",
  name: "Autumn league",
  firstSeasonName: "Season 1",
  timezone: "America/New_York",
  gameDefaults: { baseball: {} },
};
describeChange("createLeague", {
  call: (owner) => createLeague(owner, newLeague),
  document: CreateLeagueDocument,
  answer: { createLeague: { __typename: "CreateLeagueResponse", league: { id: "7" } } },
  input: newLeague,
  checksInput: true,
});

describeChange("updateLeague", {
  call: (owner) => updateLeague(owner, { leagueId: "7", name: "Winter league" }),
  document: UpdateLeagueDocument,
  answer: { updateLeague: { __typename: "UpdateLeagueResponse" } },
  input: { leagueId: "7", name: "Winter league" },
  checksInput: true,
});

const newSeason = { requestId: "request-1", leagueId: "7", name: "Season 2" };
describeChange("createSeason", {
  call: (owner) => createSeason(owner, newSeason),
  document: CreateSeasonDocument,
  answer: { createSeason: { __typename: "CreateSeasonResponse", season: { id: "72" } } },
  input: newSeason,
  checksInput: true,
});

describeChange("updateSeason", {
  call: (owner) => updateSeason(owner, { seasonId: "71", name: "Autumn 2026" }),
  document: UpdateSeasonDocument,
  answer: { updateSeason: { __typename: "UpdateSeasonResponse" } },
  input: { seasonId: "71", name: "Autumn 2026" },
  checksInput: true,
});

describeChange("updateTeam", {
  call: (owner) => updateTeam(owner, { teamId: "1", name: "Golds" }),
  document: UpdateTeamDocument,
  answer: { updateLeagueTeam: { __typename: "UpdateLeagueTeamResponse" } },
  input: { teamId: "1", name: "Golds" },
  checksInput: true,
});

const schedule = {
  seasonId: "71",
  games: [{ homeTeamId: "1", awayTeamId: "2", localStart: "2031-01-07T19:00" }],
};
describeChange("publishSchedule", {
  call: (owner) => publishSchedule(owner, schedule),
  document: PublishScheduleDocument,
  answer: { publishSchedule: { __typename: "PublishScheduleResponse" } },
  input: schedule,
  checksInput: true,
});

const seasons = { fromSeasonId: "71", toSeasonId: "72" };
describeChange("copyTeams", {
  call: (owner) => copyTeams(owner, seasons),
  document: CopyTeamsDocument,
  answer: { copyTeams: { __typename: "CopyTeamsResponse", teams: [{ id: "9" }] } },
  variables: seasons,
});

describeChange("renameDivision", {
  call: (owner) => renameDivision(owner, "5", "North"),
  document: RenameDivisionDocument,
  answer: { renameDivision: { __typename: "RenameDivisionResponse" } },
  input: { divisionId: "5", name: "North" },
  checksInput: true,
});

describeChange("removeDivision", {
  call: (owner) => removeDivision(owner, "5"),
  document: RemoveDivisionDocument,
  answer: { deleteDivision: { __typename: "DeleteDivisionResponse" } },
  variables: { divisionId: "5" },
});

it("makes one division after the other, in the order they were typed", async () => {
  const made = { data: { createDivision: { __typename: "CreateDivisionResponse" } } };
  answerEachWith(made, made);
  const names = ["North", "South"].map((name) => ({ name, requestId: `request-${name}` }));

  expect(await addDivisions("subject", "71", names)).toStrictEqual({
    kind: "worked",
    data: { notAdded: [] },
  });

  expect(sentRequests()).toEqual(
    names.map((one) =>
      expect.objectContaining({
        query: CreateDivisionDocument,
        variables: { input: { seasonId: "71", ...one } },
      }),
    ),
  );
});

describeChange("removeTeam", {
  call: (owner) => removeTeam(owner, "1"),
  document: RemoveTeamDocument,
  answer: { deleteLeagueTeam: { __typename: "HardDeletedLeagueTeamResponse" } },
  variables: { teamId: "1" },
});

describe("addTeams", () => {
  const names = ["Reds", "Blues", "Greens"].map((name) => ({ name, requestId: `request-${name}` }));
  const add = () => addTeams("subject", { seasonId: "71" }, names);
  const made = { data: { createLeagueTeam: { __typename: "CreateLeagueTeamResponse" } } };
  const refusedWith = (__typename: string) => ({
    data: { createLeagueTeam: { __typename, reference: "reference-1" } },
  });
  const sentNames = () => sentRequests().map(({ variables }) => variables.input.name);

  beforeEach(() => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  it("makes one team after the other, in the order they were typed", async () => {
    answerEachWith(made, made, made);

    expect(await add()).toStrictEqual({ kind: "worked", data: { notAdded: [] } });

    expect(sentRequests()).toEqual(
      names.map(({ name, requestId }) =>
        expect.objectContaining({
          query: CreateTeamDocument,
          variables: { input: { seasonId: "71", name, requestId } },
        }),
      ),
    );
    expect(refresh).toHaveBeenCalledOnce();
  });

  it.each([
    ["the server fails at", null],
    ["the server cannot use", refusedWith("InputError")],
  ])("names a team that %s, and makes the others", async (_what, answer) => {
    answerEachWith(made, answer, made);

    expect(await add()).toStrictEqual({ kind: "worked", data: { notAdded: ["Blues"] } });
    expect(sentNames()).toEqual(["Reds", "Blues", "Greens"]);
  });

  it.each([
    ["was refused", refusedWith("RefusedError"), { kind: "refused" }],
    [
      "needs a new sign-in",
      { data: null, errors: [{ extensions: { classification: "UNAUTHORIZED" } }] },
      { kind: "signIn" },
    ],
  ])("sends no more teams once one %s, and says so", async (_what, answer, outcome) => {
    answerEachWith(made, answer);

    expect(await add()).toMatchObject(outcome);
    expect(sentNames()).toEqual(["Reds", "Blues"]);
  });

  it("reads the page again when the server can use none of the names", async () => {
    const notUsable = refusedWith("InputError");
    answerEachWith(notUsable, notUsable, notUsable);

    expect(await add()).toMatchObject({ kind: "refused", error: { __typename: "InputError" } });
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("says what happened when no team was made", async () => {
    answerEachWith(refusedWith("RefusedError"));
    expect(await add()).toMatchObject({ kind: "refused", error: { __typename: "RefusedError" } });

    vi.mocked(refresh).mockClear();
    answerEachWith(null, null, null);
    expect(await add()).toStrictEqual({ kind: "failed" });
    expect(refresh).not.toHaveBeenCalled();
  });
});

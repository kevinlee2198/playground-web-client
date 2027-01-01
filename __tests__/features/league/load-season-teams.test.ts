import { beforeEach, expect, it, vi } from "vitest";

const { authExchange } = vi.hoisted(() => ({ authExchange: vi.fn() }));
vi.mock("@/lib/graphql/request", () => ({ authExchange }));

import { loadSeasonTeams } from "@/features/league/reads/load-season-teams";
import { mockSeasonTeam, mockSeasonTeams } from "../../../tests/fixtures/mock-data/league";

const SEASON = { leagueId: "7", seasonId: "71", forMembers: true };
const answered = (...page: Parameters<typeof mockSeasonTeams>) => ({
  kind: "answer",
  data: { league: { season: mockSeasonTeams(...page) } },
  errors: [],
});
const [reds, blues] = ["Reds", "Blues"].map((name) => mockSeasonTeam({ id: name, name }));

beforeEach(() => {
  vi.resetAllMocks();
});

it("reads every page of a large season's teams", async () => {
  authExchange
    .mockResolvedValueOnce(answered([reds], "after-reds"))
    .mockResolvedValueOnce(answered([blues]));

  expect(await loadSeasonTeams(SEASON)).toEqual({ kind: "loaded", data: [reds, blues] });
  expect(authExchange.mock.calls.map(([, variables]) => variables)).toEqual([
    { ...SEASON, after: null },
    { ...SEASON, after: "after-reds" },
  ]);
});

it("says that the teams could not be read when one page is missing", async () => {
  authExchange
    .mockResolvedValueOnce(answered([reds], "after-reds"))
    .mockResolvedValueOnce({ kind: "unavailable" });

  expect(await loadSeasonTeams(SEASON)).toEqual({ kind: "failed" });
});

import { vi } from "vitest";

vi.mock("@/lib/graphql/access-token", () => import("../../../helpers/accepted-token"));
vi.mock("@/lib/env", () => ({ env: { API_SERVER_URL: "http://backend" } }));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));

import {
  changeWeeklyGame,
  createWeeklyGame,
  setAlwaysIn,
} from "@/features/group/weekly-game/actions";
import {
  ChangeWeeklyGameDocument,
  CreateWeeklyGameDocument,
  SetAlwaysInDocument,
} from "@/features/group/weekly-game/actions.generated";
import type { CreateGameSeriesInput } from "@/graphql/inputs.generated";
import { describeChange, stubBackend } from "../../../helpers/game-action";

stubBackend();

const weeklyGame: CreateGameSeriesInput = {
  requestId: "request-1",
  groupId: "group-1",
  everyWeeks: 1,
  days: ["THURSDAY"],
  firstDay: "2031-01-09",
  startTime: "19:00",
  durationMinutes: 90,
  gameDefaults: { baseball: {} },
};
describeChange("createWeeklyGame", {
  call: (owner) => createWeeklyGame(owner, weeklyGame),
  document: CreateWeeklyGameDocument,
  answer: { createGameSeries: { __typename: "CreateGameSeriesResponse" } },
  input: weeklyGame,
  checksInput: true,
});

const weeklyChange = { seriesId: "series-1", name: null, startTime: "20:30" };
describeChange("changeWeeklyGame", {
  call: (owner) => changeWeeklyGame(owner, weeklyChange),
  document: ChangeWeeklyGameDocument,
  answer: { updateGameSeries: { __typename: "UpdateGameSeriesResponse" } },
  input: weeklyChange,
});

const variables = { seriesId: "series-1", alwaysIn: true };
describeChange("setAlwaysIn", {
  call: (owner) => setAlwaysIn(owner, variables),
  document: SetAlwaysInDocument,
  answer: { setAlwaysIn: { __typename: "SetAlwaysInResponse" } },
  variables,
});

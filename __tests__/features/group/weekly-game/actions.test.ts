import { vi } from "vitest";

vi.mock("@/lib/graphql/access-token", () => import("../../../helpers/accepted-token"));
vi.mock("@/lib/env", () => ({ env: { API_SERVER_URL: "http://backend" } }));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));

import {
  addSkipDate,
  changeWeeklyGame,
  createWeeklyGame,
  endWeeklyGame,
  removeSkipDate,
  setAlwaysIn,
} from "@/features/group/weekly-game/actions";
import {
  AddSkipDateDocument,
  ChangeWeeklyGameDocument,
  CreateWeeklyGameDocument,
  EndWeeklyGameDocument,
  RemoveSkipDateDocument,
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

const skipped = { seriesId: "series-1", date: "2031-01-30" };
describeChange("addSkipDate", {
  call: (owner) => addSkipDate(owner, skipped),
  document: AddSkipDateDocument,
  answer: { addGameSeriesSkipDate: { __typename: "AddGameSeriesSkipDateResponse" } },
  input: skipped,
  checksInput: true,
});

describeChange("removeSkipDate", {
  call: (owner) => removeSkipDate(owner, skipped),
  document: RemoveSkipDateDocument,
  answer: { removeGameSeriesSkipDate: { __typename: "RemoveGameSeriesSkipDateResponse" } },
  input: skipped,
});

const end = { seriesId: "series-1", lastDay: "2031-01-30" };
describeChange("endWeeklyGame", {
  call: (owner) => endWeeklyGame(owner, end),
  document: EndWeeklyGameDocument,
  answer: { endGameSeries: { __typename: "EndGameSeriesResponse" } },
  variables: end,
  checksInput: true,
});

const variables = { seriesId: "series-1", alwaysIn: true };
describeChange("setAlwaysIn", {
  call: (owner) => setAlwaysIn(owner, variables),
  document: SetAlwaysInDocument,
  answer: { setAlwaysIn: { __typename: "SetAlwaysInResponse" } },
  variables,
});

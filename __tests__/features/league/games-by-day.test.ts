import { expect, it } from "vitest";
import { gamesByDay } from "@/features/league/games-by-day";
import { mockSeasonGame } from "../../../tests/fixtures/mock-data/league";

function idsByDay(games: Parameters<typeof gamesByDay>[0]) {
  return gamesByDay(games).map(([day, onDay]) => [
    day,
    onDay.map((game) => ("id" in game ? game.id : null)),
  ]);
}

it("puts a game on its day at the place, also when it is the next day in UTC", () => {
  const games = [
    mockSeasonGame({ id: "evening", startDate: "2027-01-06T00:00:00Z" }),
    mockSeasonGame({ id: "late", startDate: "2027-01-06T04:30:00Z" }),
    mockSeasonGame({ id: "after midnight", startDate: "2027-01-06T05:15:00Z" }),
  ];

  expect(idsByDay(games)).toEqual([
    ["2027-01-05", ["evening", "late"]],
    ["2027-01-06", ["after midnight"]],
  ]);
});

it("shows each day once and in order when places in two zones pass midnight at different times", () => {
  const games = [
    mockSeasonGame({ id: "New York", startDate: "2027-01-06T05:15:00Z" }),
    mockSeasonGame({
      id: "Chicago",
      startDate: "2027-01-06T05:30:00Z",
      localStart: "2027-01-05T23:30",
      timeZone: "America/Chicago",
    }),
    mockSeasonGame({ id: "New York, later", startDate: "2027-01-06T05:45:00Z" }),
  ];

  expect(idsByDay(games)).toEqual([
    ["2027-01-05", ["Chicago"]],
    ["2027-01-06", ["New York", "New York, later"]],
  ]);
});

it("shows the latest day first when asked to", () => {
  const games = [
    mockSeasonGame({ id: "later", startDate: "2027-01-13T00:00:00Z" }),
    mockSeasonGame({ id: "sooner", startDate: "2027-01-06T00:00:00Z" }),
  ];

  expect(gamesByDay(games, { latestFirst: true }).map(([day]) => day)).toEqual([
    "2027-01-12",
    "2027-01-05",
  ]);
});

it("takes the written day of a game that was saved without a time", () => {
  const game = mockSeasonGame({ id: "logged", startDay: "2027-01-07" });

  expect(idsByDay([game])).toEqual([["2027-01-07", ["logged"]]]);
});

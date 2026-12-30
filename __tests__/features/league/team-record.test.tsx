import { screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { TeamRecord } from "@/features/league/team-record";
import { renderWithMessages } from "../../helpers/render-with-messages";

const NOTHING = { rank: 1, wins: 0, ties: 0, losses: 0, gamesPlayed: 0 };

it.each([
  [{ rank: 2, wins: 3, losses: 1, gamesPlayed: 4 }, "2nd · 3 wins, 1 loss"],
  [{ rank: 1, wins: 1, ties: 1, losses: 0, gamesPlayed: 2 }, "1st · 1 win, 1 tie, 0 losses"],
  [{ rank: 13, wins: 0, ties: 2, losses: 9, gamesPlayed: 11 }, "13th · 0 wins, 2 ties, 9 losses"],
  [{ rank: 23, wins: 0, losses: 11, gamesPlayed: 11 }, "23rd · 0 wins, 11 losses"],
])("shows %j as a sentence", (record, text) => {
  renderWithMessages(<TeamRecord record={{ ...NOTHING, ...record }} />);

  expect(screen.getByText(text)).toBeInTheDocument();
});

it.each([
  ["has nothing confirmed yet", NOTHING],
  ["is not in the table", undefined],
])("names no place for a team that %s", (_what, record) => {
  renderWithMessages(<TeamRecord record={record} />);

  expect(screen.getByText("No confirmed results yet")).toBeInTheDocument();
});

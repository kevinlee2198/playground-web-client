import { screen, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { StandingsTable } from "@/components/league/standings-table";
import { mockStandingsRow } from "../../../tests/fixtures/mock-data/league";
import { renderWithMessages } from "../../helpers/render-with-messages";

function shownRows() {
  return screen
    .getAllByRole("row")
    .slice(1)
    .map((row) => [...row.children].map((cell) => cell.textContent));
}

it("shows a shared place twice, and the place after it as the server counts", () => {
  const second = { rank: 2, gamesPlayed: 6, wins: 4, ties: 1, losses: 1, winPct: 0.75 };
  renderWithMessages(
    <StandingsTable
      rows={[
        mockStandingsRow("Reds", { gamesPlayed: 6, wins: 5, losses: 1, winPct: 5 / 6 }),
        mockStandingsRow("Blues", second),
        mockStandingsRow("Golds", second),
        mockStandingsRow("Greens", { rank: 4, gamesPlayed: 6, wins: 2, losses: 4, winPct: 1 / 3 }),
      ]}
    />,
  );

  expect(shownRows()).toEqual([
    ["1", "Reds", "6", "5", "0", "1", "83%"],
    ["2", "Blues", "6", "4", "1", "1", "75%"],
    ["2", "Golds", "6", "4", "1", "1", "75%"],
    ["4", "Greens", "6", "2", "0", "4", "33%"],
  ]);
});

it("shows every team with zeros before the first result, without a percentage", () => {
  renderWithMessages(<StandingsTable rows={[mockStandingsRow("Reds"), mockStandingsRow("Blues")]} />);

  expect(shownRows()).toEqual([
    ["1", "Reds", "0", "0", "0", "0", "–"],
    ["1", "Blues", "0", "0", "0", "0", "–"],
  ]);
});

it("names its columns in full for a screen reader", () => {
  renderWithMessages(<StandingsTable rows={[mockStandingsRow("Reds")]} />);

  const names = ["Place", "Team", "Games played", "Won", "Tied", "Lost", "Win percentage"];
  for (const name of names) {
    expect(screen.getByRole("columnheader", { name })).toBeInTheDocument();
  }
  expect(
    within(screen.getAllByRole("row")[1]).getByRole("rowheader", { name: "Reds" }),
  ).toBeInTheDocument();
});

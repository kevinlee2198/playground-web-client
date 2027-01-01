import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { mockOpenedWeeklyGame } from "../../../../tests/fixtures/mock-data/weekly-games";
import { renderWithMessages } from "../../../helpers/render-with-messages";

vi.mock("@/features/group/weekly-game/actions", () => ({
  addSkipDate: vi.fn(),
  removeSkipDate: vi.fn(),
}));
vi.mock("@/components/auth/page-person", () => ({ usePageSubject: () => "alice" }));
vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn() } }));

import { toast } from "@/components/ui/toast";
import { addSkipDate, removeSkipDate } from "@/features/group/weekly-game/actions";
import { SkipDates } from "@/features/group/weekly-game/skip-dates";

type Overrides = Parameters<typeof mockOpenedWeeklyGame>[0];

const shown = (overrides: Overrides = {}) => (
  <SkipDates weeklyGame={mockOpenedWeeklyGame(overrides)} today="2031-01-07" />
);
const day = () => screen.getByRole("button", { name: /^Date/ });
const add = () => fireEvent.click(screen.getByRole("button", { name: "Add" }));
const dates = () => screen.queryAllByRole("listitem").map(({ textContent }) => textContent);

async function pickDay(name: RegExp) {
  fireEvent.click(day());
  fireEvent.click(within(await screen.findByRole("grid")).getByRole("button", { name }));
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(addSkipDate).mockResolvedValue({
    kind: "worked",
    data: { __typename: "AddGameSeriesSkipDateResponse" },
  });
  vi.mocked(removeSkipDate).mockResolvedValue({
    kind: "worked",
    data: { __typename: "RemoveGameSeriesSkipDateResponse" },
  });
});

it("says that a date gets no game, and where a game that is there is cancelled", async () => {
  renderWithMessages(shown());
  expect(
    screen.getByText("For a game that is already there, cancel the game."),
  ).toBeInTheDocument();
  await pickDay(/January 30th/);
  add();

  await waitFor(() =>
    expect(addSkipDate).toHaveBeenCalledExactlyOnceWith("alice", {
      seriesId: "series-1",
      date: "2031-01-30",
    }),
  );
  expect(toast.add).not.toHaveBeenCalled();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  await waitFor(() => expect(day()).toHaveTextContent("Pick a date"));
});

it("asks for a date first, and sends nothing without one", async () => {
  renderWithMessages(shown());
  expect(day()).toHaveTextContent("Pick a date");
  add();

  await waitFor(() => expect(day()).toHaveAccessibleDescription("Required"));
  expect(addSkipDate).not.toHaveBeenCalled();
});

it("lists the dates to come, and takes one back without losing the keyboard's place", async () => {
  const { rerender } = renderWithMessages(
    shown({ skipDates: ["2031-02-06", "2031-01-02", "2031-01-30"] }),
  );
  expect(dates()).toEqual(["January 30, 2031", "February 6, 2031"]);
  vi.mocked(removeSkipDate).mockImplementation(async () => {
    rerender(shown({ skipDates: ["2031-02-06"] }));
    return { kind: "worked", data: { __typename: "RemoveGameSeriesSkipDateResponse" } };
  });
  fireEvent.click(screen.getByRole("button", { name: "Remove January 30, 2031" }));

  await waitFor(() => expect(dates()).toEqual(["February 6, 2031"]));
  expect(removeSkipDate).toHaveBeenCalledExactlyOnceWith("alice", {
    seriesId: "series-1",
    date: "2031-01-30",
  });
  await waitFor(() => expect(screen.getByRole("heading", { name: "No game on" })).toHaveFocus());
});

it("says that it can't be done for a date that has its game", async () => {
  vi.mocked(addSkipDate).mockResolvedValue({
    kind: "refused",
    error: { __typename: "RefusedError", reference: "r-1" },
  });
  renderWithMessages(shown());
  await pickDay(/January 9th/);
  add();

  await waitFor(() =>
    expect(toast.add).toHaveBeenCalledExactlyOnceWith({
      title: "That's no longer possible. This page now shows the latest.",
      type: "error",
    }),
  );
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

it("asks for another date when there would be no game anyway, and keeps the one that was chosen", async () => {
  vi.mocked(addSkipDate).mockResolvedValueOnce({
    kind: "refused",
    error: { __typename: "InputError", reference: "r-1" },
  });
  renderWithMessages(shown());
  await pickDay(/January 29th/);
  add();

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "There would be no game on that date anyway. Choose another one.",
  );
  expect(day()).toHaveTextContent("January 29, 2031");
  expect(toast.add).not.toHaveBeenCalled();

  await pickDay(/January 30th/);
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  add();
  await waitFor(() => expect(addSkipDate).toHaveBeenCalledTimes(2));
});

it("offers only the group's today and later days, up to the last one", async () => {
  renderWithMessages(shown({ lastDay: "2031-01-30" }));
  fireEvent.click(day());
  const calendar = within(await screen.findByRole("grid"));

  expect(calendar.getByRole("button", { name: /January 6th/ })).toBeDisabled();
  expect(calendar.getByRole("button", { name: /January 7th/ })).toBeEnabled();
  expect(calendar.getByRole("button", { name: /January 30th/ })).toBeEnabled();
  expect(calendar.getByRole("button", { name: /January 31st/ })).toBeDisabled();
});

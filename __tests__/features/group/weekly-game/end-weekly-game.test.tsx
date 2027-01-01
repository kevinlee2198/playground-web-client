import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { mockOpenedWeeklyGame } from "../../../../tests/fixtures/mock-data/weekly-games";
import { renderWithMessages } from "../../../helpers/render-with-messages";

const { replace } = vi.hoisted(() => ({ replace: vi.fn() }));

vi.mock("@/features/group/weekly-game/actions", () => ({ endWeeklyGame: vi.fn() }));
vi.mock("@/components/auth/page-person", () => ({ usePageSubject: () => "alice" }));
vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn() } }));
vi.mock("@/i18n/navigation", () => ({ useRouter: () => ({ replace, refresh: vi.fn() }) }));

import { toast } from "@/components/ui/toast";
import { endWeeklyGame } from "@/features/group/weekly-game/actions";
import { EndWeeklyGame } from "@/features/group/weekly-game/end-weekly-game";

async function ask(button: string, lastDay: string | null = null) {
  renderWithMessages(
    <EndWeeklyGame
      groupId="7"
      weeklyGame={mockOpenedWeeklyGame({ lastDay })}
      today="2031-01-07"
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: button }));
  return within(await screen.findByRole("alertdialog"));
}

async function pickDay(question: ReturnType<typeof within>, name: RegExp) {
  fireEvent.click(question.getByRole("button", { name: /^Last day/ }));
  fireEvent.click(within(await screen.findByRole("grid")).getByRole("button", { name }));
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(endWeeklyGame).mockResolvedValue({
    kind: "worked",
    data: { __typename: "EndGameSeriesResponse" },
  });
});

it("ends with the last day that was chosen, and opens the group", async () => {
  const question = await ask("End the weekly game");
  expect(question.getByText(/^Later games that somebody is in are cancelled/)).toBeInTheDocument();
  expect(question.getByRole("button", { name: /^Last day/ })).toHaveTextContent("January 7, 2031");
  expect(endWeeklyGame).not.toHaveBeenCalled();
  await pickDay(question, /January 30th/);
  fireEvent.click(question.getByRole("button", { name: "End" }));

  await waitFor(() => expect(replace).toHaveBeenCalledExactlyOnceWith("/group/7"));
  expect(endWeeklyGame).toHaveBeenCalledExactlyOnceWith("alice", {
    seriesId: "series-1",
    lastDay: "2031-01-30",
  });
});

it("opens on the last day that is set, which can move to a later one", async () => {
  const question = await ask("End the weekly game", "2031-01-16");
  expect(question.getByRole("button", { name: /^Last day/ })).toHaveTextContent("January 16, 2031");
  await pickDay(question, /January 30th/);

  expect(question.getByRole("button", { name: /^Last day/ })).toHaveTextContent("January 30, 2031");
});

it("ends the old one for other days, and opens the form for the new one", async () => {
  const question = await ask("Change the days");
  expect(
    question.getByText(/^This weekly game ends when you continue, even if you don't save the new one\./),
  ).toBeInTheDocument();
  expect(question.getByText(/Nobody is always in the new one yet\./)).toBeInTheDocument();
  await pickDay(question, /January 16th/);
  fireEvent.click(question.getByRole("button", { name: "Continue" }));

  await waitFor(() =>
    expect(replace).toHaveBeenCalledExactlyOnceWith("/group/7/weekly-game?after=series-1"),
  );
  expect(endWeeklyGame).toHaveBeenCalledExactlyOnceWith("alice", {
    seriesId: "series-1",
    lastDay: "2031-01-16",
  });
});

it("asks for another day when the chosen one has passed, and keeps the question open", async () => {
  vi.mocked(endWeeklyGame).mockResolvedValue({
    kind: "refused",
    error: { __typename: "InputError", reference: "r-1" },
  });
  const question = await ask("End the weekly game");
  fireEvent.click(question.getByRole("button", { name: "End" }));

  expect(await question.findByRole("alert")).toHaveTextContent("Choose today or a later day.");
  expect(replace).not.toHaveBeenCalled();
  expect(toast.add).not.toHaveBeenCalled();
});

it("says that it can't be done, and opens nothing", async () => {
  vi.mocked(endWeeklyGame).mockResolvedValue({
    kind: "refused",
    error: { __typename: "RefusedError", reference: "r-1" },
  });
  const question = await ask("Change the days");
  fireEvent.click(question.getByRole("button", { name: "Continue" }));

  await waitFor(() =>
    expect(toast.add).toHaveBeenCalledExactlyOnceWith({
      title: "That's no longer possible. This page now shows the latest.",
      type: "error",
    }),
  );
  expect(replace).not.toHaveBeenCalled();
});

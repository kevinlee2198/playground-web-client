import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { readScheduleDraft as ReadScheduleDraft } from "@/features/league/reads/read-schedule-draft";
import { mockDraftGame } from "../../../tests/fixtures/mock-data/league";
import { BOSTON_COMMON_LINE } from "../../helpers/location-search";
import { pickDay } from "../../helpers/pick-day";
import { renderWithMessages } from "../../helpers/render-with-messages";

const { readScheduleDraft, refresh } = vi.hoisted(() => ({
  readScheduleDraft: vi.fn<typeof ReadScheduleDraft>(),
  refresh: vi.fn(),
}));

vi.mock("@/features/league/reads/read-schedule-draft", () => ({ readScheduleDraft }));
vi.mock("@/i18n/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("@/components/location/use-location-search", () => import("../../helpers/location-search"));

import { Schedule } from "@/features/league/schedule/schedule";

const TODAY = "2031-01-07";

function open(teamCount = 2, divisionId?: string) {
  const names = ["Reds", "Blues", "Greens"];
  const teams = Array.from({ length: teamCount }, (_, index) => {
    const name = names[index] ?? `Team ${index + 1}`;
    return { id: `team-${name}`, name };
  });
  renderWithMessages(
    <Schedule leagueId="7" seasonId="71" divisionId={divisionId} teams={teams} today={TODAY} />,
  );
}

function type(label: string | RegExp, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function pickPlace() {
  type("Where?", "Boston");
  fireEvent.click(screen.getByRole("option", { name: BOSTON_COMMON_LINE }));
}

const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const show = () => press("Show me the schedule");
const fields = () => screen.queryByLabelText("Courts or fields");

function addTimes(...times: string[]) {
  for (const time of times) {
    press("Add a time");
    type(`Start time ${screen.getAllByLabelText(/^Start time/).length}`, time);
  }
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(`${TODAY}T12:00:00Z`) });
  readScheduleDraft.mockResolvedValue({ kind: "loaded", data: [mockDraftGame("Reds", "Blues")] });
  return () => vi.useRealTimers();
});

describe("what the numbers mean", () => {
  it.each([
    [12, "10", "6 games an evening, 1 slot. Each team plays 10 of the 11 others."],
    [12, "11", "6 games an evening, 1 slot. Everybody plays everybody."],
    [11, "10", "5 games an evening, 1 slot. Each team plays 9 or 10 of the 10 others."],
    [11, "11", "5 games an evening, 1 slot. Everybody plays everybody."],
    [2, "1", "1 game an evening, 1 slot. Everybody plays everybody."],
  ])("for %i teams and %s weeks", (teams, weeks, sentence) => {
    open(teams);
    type("Weeks", weeks);

    expect(screen.getByText(sentence)).toBeVisible();
  });

  it("counts a time and a field once, also when it is there twice", () => {
    open(12);
    pickPlace();
    type("Courts or fields", "North\n north \nSouth\n");
    addTimes("20:00", "19:00");

    expect(screen.getByText(/^6 games an evening, 4 slots\./)).toBeVisible();
  });

  it("says nothing while a number is missing", () => {
    open(12);
    type("Weeks", "");

    expect(screen.queryByText(/an evening/)).toBeNull();
  });
});

describe("the form", () => {
  it("asks for what was entered, each time and field once", async () => {
    open(2, "n");
    await pickDay(/^First evening/, /January 14th/);
    addTimes("20:30", "19:00");
    pickPlace();
    type("Courts or fields", " North \nnorth\n\nSouth");
    type("Weeks", "3");
    await pickDay(/^No play on/, /January 28th/);
    await pickDay(/^No play on/, /January 21st/);
    press("Remove Tuesday, Jan 28, 2031");
    expect(screen.getByRole("button", { name: /^No play on/ })).toHaveFocus();
    show();

    await waitFor(() => expect(readScheduleDraft).toHaveBeenCalledOnce());
    expect(readScheduleDraft).toHaveBeenCalledWith({
      leagueId: "7",
      seasonId: "71",
      input: {
        divisionId: "n",
        firstDate: "2031-01-14",
        startTimes: ["19:00", "20:30"],
        courts: ["North", "South"],
        weeks: 3,
        skipDates: ["2031-01-21"],
      },
    });
  });

  it("adds a day without play when it is chosen, not when the arrow keys pass it", async () => {
    open();
    press("No play on Pick a date");
    await screen.findByRole("grid");
    const passed = document.activeElement!;
    fireEvent.keyDown(passed, { key: "ArrowRight" });
    await waitFor(() => expect(passed).not.toHaveFocus());
    expect(screen.queryByRole("list", { name: "No play on" })).toBeNull();
    const announced = document.querySelector("form [aria-live=polite]");
    fireEvent.click(document.activeElement!);

    const list = await screen.findByRole("list", { name: "No play on" });
    expect(announced).toContainElement(list);
    const days = within(list);
    expect(days.getAllByRole("listitem")).toHaveLength(1);
    expect(days.getByText("Wednesday, Jan 8, 2031")).toBeVisible();
  });

  it("draws no time while a start time is empty", () => {
    open();
    addTimes("");

    expect(screen.getByLabelText("Start time 1")).not.toHaveClass("not-focus-within:text-transparent");
    expect(screen.getByLabelText("Start time 2")).toHaveClass("not-focus-within:text-transparent");
  });

  it("has fields only at a place", async () => {
    open();
    expect(fields()).toBeNull();
    pickPlace();
    type("Courts or fields", "North");
    press("Clear location");
    expect(fields()).toBeNull();
    pickPlace();

    expect(fields()).toHaveValue("");
  });

  it("takes 1 to 8 start times, and each must be a time", async () => {
    open();
    expect(screen.queryByRole("button", { name: /^Remove/ })).toBeNull();
    for (let times = 1; times < 8; times++) press("Add a time");
    expect(screen.getAllByLabelText(/^Start time \d/)).toHaveLength(8);
    expect(screen.getByRole("button", { name: "Add a time" })).toHaveAttribute("aria-disabled", "true");

    for (let times = 8; times > 2; times--) press("Remove Start time 2");
    await act(async () => {});
    show();
    expect(await screen.findByText("Required")).toBeVisible();
    press("Remove Start time 2");
    expect(screen.getByLabelText(/^Start time \d/)).toHaveValue("19:00");
    expect(screen.getByRole("button", { name: "Add a time" })).toHaveFocus();
    show();

    await waitFor(() => expect(readScheduleDraft).toHaveBeenCalledOnce());
  });

  const lines = (count: number) => Array.from({ length: count }, (_, i) => `F${i}`).join("\n");

  it.each([
    ["Weeks", "1", "0", "Enter a whole number from 1 to 20."],
    ["Weeks", "20", "21", "Enter a whole number from 1 to 20."],
    ["Courts or fields", lines(12), lines(13), "12 is the most."],
    [
      "Courts or fields",
      "x".repeat(50),
      "x".repeat(51),
      `${"x".repeat(51)} is longer than 50 characters.`,
    ],
  ])("%s has a limit", async (label, allowed, refused, complaint) => {
    open();
    pickPlace();
    type(label, refused);
    show();
    expect(await screen.findByText(complaint)).toBeVisible();
    expect(readScheduleDraft).not.toHaveBeenCalled();

    type(label, allowed);
    show();
    await waitFor(() => expect(readScheduleDraft).toHaveBeenCalledOnce());
  });

  it("asks nothing when there are too few slots, and stays as it was", async () => {
    open(12);
    addTimes("20:00", "21:00", "22:00", "23:00");
    show();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "12 teams need 6 games an evening. You have 5 slots.",
    );
    expect(readScheduleDraft).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Start time 5")).toHaveValue("23:00");

    addTimes("18:00");
    expect(screen.queryByRole("alert")).toBeNull();
    show();
    await waitFor(() => expect(readScheduleDraft).toHaveBeenCalledOnce());
  });
});

describe("the answer", () => {
  it("is shown by evening, with the team that is free", async () => {
    readScheduleDraft.mockResolvedValue({
      kind: "loaded",
      data: [
        mockDraftGame("Reds", "Blues", { localStart: "2031-01-07T19:00", court: "North" }),
        mockDraftGame("Greens", "Reds", { localStart: "2031-01-14T20:30" }),
      ],
    });
    open(3);
    show();

    const first = await screen.findByRole("region", { name: "Tuesday, Jan 7, 2031" });
    expect(first).toHaveTextContent(/7:00\sPMRedsBluesNorthFree: Greens$/);
    expect(screen.getByRole("region", { name: "Tuesday, Jan 14, 2031" })).toHaveTextContent(
      /8:30\sPMGreensRedsFree: Blues$/,
    );
    expect(screen.queryByRole("button", { name: "Show me the schedule" })).toBeNull();
    expect(screen.getByRole("heading", { name: "Proposed schedule" })).toHaveFocus();
  });

  it("is asked for once, however often the button is pressed", async () => {
    readScheduleDraft.mockReturnValue(new Promise(() => {}));
    open();
    show();
    fireEvent.click(await screen.findByRole("button", { name: /^Loading/ }));
    await act(async () => {});

    expect(readScheduleDraft).toHaveBeenCalledOnce();
  });

  it("no longer says that it failed once the form is changed", async () => {
    readScheduleDraft.mockResolvedValueOnce({ kind: "failed" });
    open();
    show();
    await screen.findByRole("button", { name: "Try again" });
    type("Weeks", "3");

    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });

  it("gives way to the form, filled in as before", async () => {
    open();
    pickPlace();
    type("Courts or fields", "North");
    type("Weeks", "3");
    show();
    await screen.findByRole("heading", { name: "Proposed schedule" });
    expect(screen.queryByText(/^Free/)).toBeNull();
    press("Back to the form");

    expect(screen.getByRole("form", { name: "Make the schedule" })).toHaveFocus();
    expect(screen.getByLabelText("Weeks")).toHaveValue(3);
    expect(fields()).toHaveValue("North");
    expect(screen.queryByRole("heading", { name: "Proposed schedule" })).toBeNull();
  });

  it("can fail, and comes when it is asked for again", async () => {
    readScheduleDraft.mockResolvedValueOnce({ kind: "failed" });
    open();
    type("Weeks", "3");
    show();
    expect(await within(await screen.findByRole("alert")).findByText("Something went wrong")).toBeVisible();
    expect(screen.getByLabelText("Weeks")).toHaveValue(3);
    press("Try again");

    expect(await screen.findByRole("heading", { name: "Proposed schedule" })).toHaveFocus();
    expect(refresh).not.toHaveBeenCalled();
  });

  it.each([
    [
      "none because the teams changed",
      { kind: "loaded" as const, data: [] },
      "That doesn't fit: the teams have changed. This page now shows the latest.",
    ],
    [
      "no longer theirs to see",
      { kind: "notFound" as const },
      "That's no longer possible. This page now shows the latest.",
    ],
  ])("can be %s: the page is read again", async (_what, answer, sentence) => {
    readScheduleDraft.mockResolvedValue(answer);
    open();
    show();

    expect(await screen.findByRole("alert")).toHaveTextContent(sentence);
    expect(refresh).toHaveBeenCalledOnce();
    expect(screen.getByRole("button", { name: "Show me the schedule" })).toBeEnabled();
  });
});

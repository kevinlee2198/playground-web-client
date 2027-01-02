import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { publishSchedule as PublishSchedule } from "@/features/league/actions";
import type { readScheduleDraft as ReadScheduleDraft } from "@/features/league/reads/read-schedule-draft";
import { mockDraftGame, mockSeasonTeam } from "../../../tests/fixtures/mock-data/league";
import {
  bostonCommon,
  BOSTON_COMMON_LINE,
  found,
  searchAnswers,
} from "../../helpers/location-search";
import { pickDay } from "../../helpers/pick-day";
import { renderWithMessages } from "../../helpers/render-with-messages";

const { publishSchedule, readScheduleDraft, refresh, replace, say } = vi.hoisted(() => ({
  publishSchedule: vi.fn<typeof PublishSchedule>(),
  readScheduleDraft: vi.fn<typeof ReadScheduleDraft>(),
  refresh: vi.fn(),
  replace: vi.fn(),
  say: vi.fn(),
}));

vi.mock("@/features/league/reads/read-schedule-draft", () => ({ readScheduleDraft }));
vi.mock("@/i18n/navigation", () => ({ useRouter: () => ({ refresh, replace }) }));
vi.mock("@/features/league/actions", () => ({ publishSchedule }));
vi.mock("@/components/auth/page-person", () => ({ usePageSubject: () => "alice" }));
vi.mock("@/components/ui/toast", () => ({ toast: { add: say } }));
vi.mock("@/components/location/use-location-search", () => import("../../helpers/location-search"));

import { FocusOnArrival } from "@/components/playground/arrival";
import { Schedule } from "@/features/league/schedule/schedule";

const TODAY = "2031-01-07";

function draft(games = [mockDraftGame("Reds", "Blues")], teams = ["Reds", "Blues"]) {
  return {
    kind: "loaded" as const,
    data: { games, teams: teams.map((name) => mockSeasonTeam({ id: `team-${name}`, name })) },
  };
}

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
  fireEvent.mouseDown(screen.getByRole("option", { name: BOSTON_COMMON_LINE }));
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
  readScheduleDraft.mockResolvedValue(draft());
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

  it.each([
    ["an own place", {}, true],
    ["a place from the map", { mapPlaceId: "map-1" }, false],
  ])("warns about a public address or not, for %s", (_what, changes, isSaid) => {
    searchAnswers({ answer: found([{ ...bostonCommon, ...changes }]) });
    open();
    pickPlace();

    expect(
      screen.queryByText("Everyone who can see this game can see this address until the game is over.") !== null,
    ).toBe(isSaid);
    searchAnswers();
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
  it("is shown by evening, with the team that is free, and without one that has left", async () => {
    readScheduleDraft.mockResolvedValue(
      draft(
        [
          mockDraftGame("Reds", "Blues", { localStart: "2031-01-07T19:00", court: "North" }),
          mockDraftGame("Greens", "Reds", { localStart: "2031-01-14T20:30" }),
        ],
        ["Reds", "Blues", "Greens"],
      ),
    );
    open(4);
    addTimes("20:30");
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
      draft([]),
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

describe("Publish", () => {
  const worked = { kind: "worked", data: { __typename: "PublishScheduleResponse" } } as const;
  const publish = () => press("Publish the schedule");

  async function openDraft(divisionId?: string) {
    open(2, divisionId);
    pickPlace();
    type("Courts or fields", "North");
    show();
    await screen.findByRole("heading", { name: "Proposed schedule" });
  }

  const page = (content: ReactNode) => (
    <main id="main-content">
      <FocusOnArrival />
      <h1>Make the schedule</h1>
      {content}
    </main>
  );

  async function openDraftOnPage() {
    const teams = ["Reds", "Blues"].map((name) => ({ id: `team-${name}`, name }));
    const rendered = renderWithMessages(
      page(<Schedule leagueId="7" seasonId="71" teams={teams} today={TODAY} />),
    );
    show();
    await screen.findByRole("heading", { name: "Proposed schedule" });
    return rendered;
  }

  function refuseWith(__typename: "RefusedError" | "InputError") {
    publishSchedule.mockResolvedValueOnce({
      kind: "refused",
      error: { __typename, reference: "reference-1" },
    });
  }

  it("sends the games as shown, at the form's place, and moves on to the division's games", async () => {
    publishSchedule.mockResolvedValue(worked);
    readScheduleDraft.mockResolvedValue(
      draft([
        mockDraftGame("Reds", "Blues", { court: "North" }),
        mockDraftGame("Blues", "Reds", { localStart: "2031-01-14T20:30", court: "North" }),
      ]),
    );
    await openDraft("n");
    expect(screen.getByText("Everybody else on a team gets one message.")).toBeVisible();
    publish();

    await waitFor(() =>
      expect(replace).toHaveBeenCalledExactlyOnceWith("/league/7?season=71&division=n"),
    );
    const [away, home] = ["team-Blues", "team-Reds"];
    expect(publishSchedule).toHaveBeenCalledExactlyOnceWith("alice", {
      seasonId: "71",
      divisionId: "n",
      place: { own: bostonCommon },
      games: [
        { homeTeamId: home, awayTeamId: away, localStart: "2031-01-07T19:00", court: "North" },
        { homeTeamId: away, awayTeamId: home, localStart: "2031-01-14T20:30", court: "North" },
      ],
    });
  });

  it("sends no division, place or court where there is none", async () => {
    publishSchedule.mockResolvedValue(worked);
    open();
    show();
    await screen.findByRole("heading", { name: "Proposed schedule" });
    publish();

    await waitFor(() => expect(replace).toHaveBeenCalledExactlyOnceWith("/league/7?season=71"));
    const [, input] = publishSchedule.mock.lastCall!;
    expect(input.divisionId).toBeUndefined();
    expect(input.place).toBeUndefined();
    expect(input.games[0].court).toBeNull();
  });

  it("says that it is under way, and nothing else can be pressed meanwhile", async () => {
    const { promise, resolve } = Promise.withResolvers<typeof worked>();
    publishSchedule.mockReturnValue(promise);
    await openDraft();
    publish();
    fireEvent.click(await screen.findByRole("button", { name: "Publishing…" }));
    press("Back to the form");
    await act(async () => {});

    expect(publishSchedule).toHaveBeenCalledOnce();
    expect(screen.getByRole("heading", { name: "Proposed schedule" })).toBeVisible();
    await act(async () => resolve(worked));
  });

  it("gives way to the form, filled in as before, when it is refused", async () => {
    refuseWith("RefusedError");
    await openDraft();
    publish();

    await waitFor(() =>
      expect(screen.getByRole("form", { name: "Make the schedule" })).toHaveFocus(),
    );
    expect(fields()).toHaveValue("North");
    expect(say).toHaveBeenCalledExactlyOnceWith({
      title: "That's no longer possible. This page now shows the latest.",
      type: "error",
    });
  });

  it("leaves the focus on the page's title when the refreshed page has no form", async () => {
    refuseWith("RefusedError");
    const { rerender } = await openDraftOnPage();
    publish();
    await waitFor(() =>
      expect(screen.getByRole("form", { name: "Make the schedule" })).toHaveFocus(),
    );
    rerender(page(null));

    await waitFor(() => expect(screen.getByRole("heading", { level: 1 })).toHaveFocus());
  });

  it("says what to do about a start in the past, and keeps the schedule and the form", async () => {
    refuseWith("InputError");
    await openDraft();
    publish();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The first evening has already started. Go back to the form and choose a later day or time.",
    );
    expect(say).not.toHaveBeenCalled();
    press("Back to the form");
    expect(fields()).toHaveValue("North");
  });

  it("can be pressed again when it failed", async () => {
    publishSchedule.mockResolvedValueOnce({ kind: "failed" }).mockResolvedValueOnce(worked);
    await openDraft();
    publish();
    await waitFor(() =>
      expect(say).toHaveBeenCalledWith({
        title: "Something went wrong. Try again.",
        type: "error",
      }),
    );
    expect(replace).not.toHaveBeenCalled();
    publish();

    await waitFor(() => expect(replace).toHaveBeenCalledOnce());
  });
});

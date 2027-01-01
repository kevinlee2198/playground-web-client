import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import {
  mockOpenedWeeklyGame,
  mockTouchedGame,
} from "../../../../tests/fixtures/mock-data/weekly-games";
import { BOSTON_COMMON_LINE, bostonCommon } from "../../../helpers/location-search";
import { pickDay } from "../../../helpers/pick-day";
import { renderWithMessages } from "../../../helpers/render-with-messages";

const { replace } = vi.hoisted(() => ({ replace: vi.fn() }));

vi.mock("@/features/group/weekly-game/actions", () => ({
  changeWeeklyGame: vi.fn(),
  createWeeklyGame: vi.fn(),
  addSkipDate: vi.fn(),
  removeSkipDate: vi.fn(),
  endWeeklyGame: vi.fn(),
}));
vi.mock("@/components/auth/page-person", () => ({ usePageSubject: () => "alice" }));
vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn() } }));
vi.mock("@/i18n/navigation", () => ({ useRouter: () => ({ replace, refresh: vi.fn() }) }));
vi.mock(
  "@/components/location/use-location-search",
  () => import("../../../helpers/location-search"),
);

import { toast } from "@/components/ui/toast";
import { changeWeeklyGame, createWeeklyGame } from "@/features/group/weekly-game/actions";
import { ChangeWeeklyGame } from "@/features/group/weekly-game/change-weekly-game";
import { GameStatus } from "@/graphql/enums.generated";

const open = (overrides: Parameters<typeof mockOpenedWeeklyGame>[0] = {}) =>
  renderWithMessages(
    <ChangeWeeklyGame
      groupId="7"
      weeklyGame={mockOpenedWeeklyGame(overrides)}
      today="2031-01-07"
    />,
  );
const save = () => fireEvent.click(screen.getByRole("button", { name: "Save" }));

function type(label: RegExp, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

async function pickFormat(option: string) {
  fireEvent.keyDown(screen.getByPlaceholderText("Select a format"), { key: "ArrowDown" });
  fireEvent.click(await screen.findByRole("option", { name: option }));
}

async function sentInput() {
  save();
  await waitFor(() => expect(changeWeeklyGame).toHaveBeenCalledOnce());
  const [owner, input] = vi.mocked(changeWeeklyGame).mock.lastCall!;
  expect(owner).toBe("alice");
  return input;
}

const pressOtherDays = () =>
  fireEvent.click(screen.getByRole("switch", { name: "Change the days" }));
const day = (name: string) => screen.getByRole("checkbox", { name });
const dayField = (label: RegExp) => screen.getByRole("button", { name: label });
const OLD_LAST_DAY = /^Last day of the old weekly game/;

async function sentNewOne() {
  save();
  await waitFor(() => expect(createWeeklyGame).toHaveBeenCalledOnce());
  const [owner, input] = vi.mocked(createWeeklyGame).mock.lastCall!;
  expect(owner).toBe("alice");
  return input;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(changeWeeklyGame).mockResolvedValue({
    kind: "worked",
    data: { __typename: "UpdateGameSeriesResponse" },
  });
  vi.mocked(createWeeklyGame).mockResolvedValue({
    kind: "worked",
    data: { __typename: "CreateGameSeriesResponse" },
  });
});

it("names the games a change touches, and those that keep what was changed by hand", () => {
  open({
    comingGames: [
      mockTouchedGame("a", "2031-01-09"),
      mockTouchedGame("b", "2031-01-16"),
      mockTouchedGame("c", "2031-01-23", { changedByHand: true }),
      mockTouchedGame("d", "2031-01-30", { gameStatus: GameStatus.CANCELLED }),
    ],
  });

  expect(
    screen.getByText(
      "January 9, January 16, and January 23 change too, and the people in them are told of a new time or place. What was changed by hand on January 23 stays.",
    ),
  ).toBeInTheDocument();
});

it("says that today's game keeps a time that has passed", () => {
  open({
    comingGames: [mockTouchedGame("a", "2031-01-07"), mockTouchedGame("b", "2031-01-09")],
  });

  expect(
    screen.getByText(/^January 7 and January 9 change too.* Today's game keeps its time if the new one has passed already\.$/),
  ).toBeInTheDocument();
});

it("says nothing about today when there is no game today", () => {
  open();

  expect(screen.queryByText(/Today's game/)).not.toBeInTheDocument();
});

it("names no game when none is coming", () => {
  open({ comingGames: [] });

  expect(screen.queryByText(/change too|by hand/)).not.toBeInTheDocument();
});

it("asks for what can change, and not for the sport and the days", () => {
  open();

  expect(screen.getByLabelText(/^Name/)).toHaveValue("Thursday run");
  expect(screen.getByLabelText(/^Time/)).toHaveValue("19:00");
  expect(screen.queryByPlaceholderText("Select a sport")).not.toBeInTheDocument();
  expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  expect(screen.queryByRole("radio")).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /^(First|Last) day/ })).not.toBeInTheDocument();
});

it("sends only what was changed, and opens the group", async () => {
  open();
  type(/^Time/, "20:30");

  expect(await sentInput()).toEqual({ seriesId: "series-1", startTime: "20:30" });
  await waitFor(() => expect(replace).toHaveBeenCalledExactlyOnceWith("/group/7"));
});

it("sends a new length", async () => {
  open();
  type(/^Length/, "60");

  expect(await sentInput()).toEqual({ seriesId: "series-1", durationMinutes: 60 });
});

it("sends nothing when nothing was changed, and opens the group", async () => {
  open();
  save();

  await waitFor(() => expect(replace).toHaveBeenCalledExactlyOnceWith("/group/7"));
  expect(changeWeeklyGame).not.toHaveBeenCalled();
});

it("takes the name, the limit of places and the court away", async () => {
  const place = { name: "Boston Common", address: null, coordinates: null, venue: null };
  open({ places: 10, place, court: "Court 2" });
  type(/^Name/, " ");
  type(/Places/, "");
  type(/Court/, "");

  expect(await sentInput()).toEqual({
    seriesId: "series-1",
    name: null,
    places: null,
    court: null,
  });
});

it("sends a new place with its court", async () => {
  open();
  type(/Where/, "Boston");
  fireEvent.mouseDown(screen.getByRole("option", { name: BOSTON_COMMON_LINE }));
  type(/Court/, "Court 3");

  expect(await sentInput()).toEqual({
    seriesId: "series-1",
    place: { own: bostonCommon },
    court: "Court 3",
  });
});

it("keeps the other settings and the places with a new format", async () => {
  open({
    sportType: "TENNIS",
    gameDefaults: {
      __typename: "TennisGameMetadata",
      tennisFormat: "SINGLES",
      tennisBestOf: 3,
      tiebreakFinalSet: true,
    },
    places: 12,
  });
  expect(screen.queryByText("A game that has teams keeps its format.")).not.toBeInTheDocument();
  await pickFormat("Doubles");

  expect(screen.getByText("A game that has teams keeps its format.")).toBeInTheDocument();
  expect(screen.getByLabelText(/Places/)).toHaveValue(12);
  expect(await sentInput()).toEqual({
    seriesId: "series-1",
    gameDefaults: { tennis: { format: "DOUBLES", bestOf: 3, tiebreakFinalSet: true } },
  });
});

it("gives other days: one save ends the old one and makes the new one, with what was entered", async () => {
  open({ firstDay: "2031-01-02" });
  type(/^Time/, "20:30");
  pressOtherDays();

  expect(
    screen.getByText(
      /^When you save, this weekly game ends on January 7, 2031 and the new one begins\. Nobody is always in the new one yet\. Later games that somebody is in are cancelled/,
    ),
  ).toBeInTheDocument();
  expect(screen.queryByText(/change too/)).not.toBeInTheDocument();
  expect(day("Thursday")).toBeChecked();
  expect(screen.getByRole("switch", { name: "Set a last day" })).not.toBeChecked();
  fireEvent.click(day("Thursday"));
  fireEvent.click(day("Tuesday"));
  await pickDay(OLD_LAST_DAY, /January 16th/);
  expect(dayField(/^First day/)).toHaveTextContent("January 17, 2031");

  expect(await sentNewOne()).toEqual({
    requestId: expect.any(String),
    groupId: "7",
    name: "Thursday run",
    everyWeeks: 1,
    days: ["TUESDAY"],
    firstDay: "2031-01-17",
    startTime: "20:30",
    durationMinutes: 90,
    places: 10,
    gameDefaults: { basketball: { format: "FIVE_ON_FIVE", periods: 4 } },
    replaces: { seriesId: "series-1", lastDay: "2031-01-16" },
  });
  await waitFor(() => expect(replace).toHaveBeenCalledExactlyOnceWith("/group/7"));
  expect(changeWeeklyGame).not.toHaveBeenCalled();
});

it("tells a screen reader what the save will do as soon as other days are switched on", () => {
  open();
  const regions = screen.getAllByRole("status");
  pressOtherDays();

  expect(regions.map(({ textContent }) => textContent)).toContainEqual(
    expect.stringMatching(/^When you save, this weekly game ends on January 7, 2031/),
  );
});

it("begins the new one after the last day that is set already", () => {
  open({ firstDay: "2031-01-02", lastDay: "2031-01-30" });
  pressOtherDays();

  expect(dayField(OLD_LAST_DAY)).toHaveTextContent("January 30, 2031");
  expect(dayField(/^First day/)).toHaveTextContent("January 31, 2031");
});

it("keeps every second week in its weeks, and says what the first day decides", async () => {
  open({ firstDay: "2031-01-02", everyWeeks: 2 });
  pressOtherDays();
  expect(dayField(/^First day/)).toHaveTextContent("January 13, 2031");
  expect(
    screen.getByText("Every second week counts from the week of the first day."),
  ).toBeInTheDocument();

  fireEvent.click(screen.getByRole("radio", { name: "Every week" }));
  await waitFor(() => expect(dayField(/^First day/)).toHaveTextContent("January 8, 2031"));
  expect(screen.queryByText(/^Every second week counts/)).not.toBeInTheDocument();
});

it("keeps a first day that was chosen when the old one's last day moves", async () => {
  open({ firstDay: "2031-01-02" });
  pressOtherDays();
  await pickDay(/^First day/, /January 21st/);
  await pickDay(OLD_LAST_DAY, /January 16th/);

  expect(dayField(/^First day/)).toHaveTextContent("January 21, 2031");
});

it("says that dates without a game don't come along, when the new one could have a game then", async () => {
  const LEFT_BEHIND = /^The dates under “No game on” don't come along\./;
  open({ skipDates: ["2031-01-16"] });
  expect(screen.queryByText(LEFT_BEHIND)).not.toBeInTheDocument();
  pressOtherDays();
  expect(screen.getByText(LEFT_BEHIND)).toBeInTheDocument();

  await pickDay(OLD_LAST_DAY, /January 16th/);
  expect(screen.queryByText(LEFT_BEHIND)).not.toBeInTheDocument();
});

it("changes the weekly game itself after all when other days are taken back", async () => {
  open();
  type(/^Time/, "20:30");
  pressOtherDays();
  fireEvent.click(day("Thursday"));
  save();
  await screen.findByText("Choose at least one day.");
  pressOtherDays();

  expect(await sentInput()).toEqual({ seriesId: "series-1", startTime: "20:30" });
  expect(createWeeklyGame).not.toHaveBeenCalled();
});

it("keeps what was entered when the days must be fixed, and complains until something is changed", async () => {
  vi.mocked(createWeeklyGame).mockResolvedValue({
    kind: "refused",
    error: { __typename: "InputError", reference: "r-1" },
  });
  open();
  type(/^Time/, "20:30");
  pressOtherDays();
  save();

  expect(await screen.findByRole("alert")).toHaveTextContent("Check the days and the dates.");
  expect(screen.getByLabelText(/^Time/)).toHaveValue("20:30");
  expect(screen.getByRole("switch", { name: "Change the days" })).toBeChecked();
  expect(replace).not.toHaveBeenCalled();

  await pickDay(OLD_LAST_DAY, /January 16th/);
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

it("sends the same again when no answer came, so that only one new one is made", async () => {
  vi.mocked(createWeeklyGame).mockResolvedValueOnce({ kind: "failed" });
  open();
  pressOtherDays();
  save();
  await waitFor(() => expect(toast.add).toHaveBeenCalledOnce());
  await waitFor(() => expect(screen.getByRole("button", { name: "Save" })).toBeEnabled());
  expect(screen.getByRole("switch", { name: "Change the days" })).toBeChecked();
  expect(replace).not.toHaveBeenCalled();

  save();
  await waitFor(() => expect(replace).toHaveBeenCalledOnce());
  const [[, first], [, second]] = vi.mocked(createWeeklyGame).mock.calls;
  expect(second).toEqual(first);
});

it("says that it can't be done when somebody else ended the old one meanwhile", async () => {
  vi.mocked(createWeeklyGame).mockResolvedValue({
    kind: "refused",
    error: { __typename: "RefusedError", reference: "r-1" },
  });
  open();
  pressOtherDays();
  save();

  await waitFor(() =>
    expect(toast.add).toHaveBeenCalledExactlyOnceWith({
      title: "That's no longer possible. This page now shows the latest.",
      type: "error",
    }),
  );
  expect(replace).not.toHaveBeenCalled();
});

it("says before the end that changes not saved are lost, when there are some", async () => {
  const LOST = /The changes you haven't saved are lost\./;
  open();
  fireEvent.click(screen.getByRole("button", { name: "End the weekly game" }));
  const question = await screen.findByRole("alertdialog");
  expect(within(question).queryByText(LOST)).not.toBeInTheDocument();
  fireEvent.click(within(question).getByRole("button", { name: "Cancel" }));
  await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());

  type(/Where/, "Boston");
  fireEvent.mouseDown(screen.getByRole("option", { name: BOSTON_COMMON_LINE }));
  fireEvent.click(screen.getByRole("button", { name: "End the weekly game" }));
  expect(within(await screen.findByRole("alertdialog")).getByText(LOST)).toBeInTheDocument();
});

it("says that it can't be done, and keeps what was entered", async () => {
  vi.mocked(changeWeeklyGame).mockResolvedValue({
    kind: "refused",
    error: { __typename: "RefusedError", reference: "r-1" },
  });
  open();
  type(/^Time/, "20:30");
  save();

  await waitFor(() =>
    expect(toast.add).toHaveBeenCalledExactlyOnceWith({
      title: "That's no longer possible. This page now shows the latest.",
      type: "error",
    }),
  );
  expect(screen.getByLabelText(/^Time/)).toHaveValue("20:30");
  expect(replace).not.toHaveBeenCalled();
});

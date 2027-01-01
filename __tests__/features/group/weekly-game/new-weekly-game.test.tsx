import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import type { ComponentProps } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { mockOpenedWeeklyGame } from "../../../../tests/fixtures/mock-data/weekly-games";
import { BOSTON_COMMON_LINE } from "../../../helpers/location-search";
import { renderWithMessages } from "../../../helpers/render-with-messages";

const { replace } = vi.hoisted(() => ({ replace: vi.fn() }));

vi.mock("@/features/group/weekly-game/actions", () => ({ createWeeklyGame: vi.fn() }));
vi.mock("@/components/auth/page-person", () => ({ usePageSubject: () => "alice" }));
vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn() } }));
vi.mock("@/i18n/navigation", () => ({ useRouter: () => ({ replace, refresh: vi.fn() }) }));
vi.mock(
  "@/components/location/use-location-search",
  () => import("../../../helpers/location-search"),
);

import { toast } from "@/components/ui/toast";
import { createWeeklyGame } from "@/features/group/weekly-game/actions";
import { NewWeeklyGame } from "@/features/group/weekly-game/new-weekly-game";

type Group = ComponentProps<typeof NewWeeklyGame>["group"];

const TODAY = "2031-01-07";

const open = (group: Partial<Group> = {}) =>
  renderWithMessages(
    <NewWeeklyGame
      group={{ id: "7", sportType: "BASEBALL", ...group }}
      today={TODAY}
      firstDay={TODAY}
    />,
  );
const save = () => fireEvent.click(screen.getByRole("button", { name: "Save" }));
const day = (name: string) => screen.getByRole("checkbox", { name });
const pressSwitch = () => fireEvent.click(screen.getByRole("switch", { name: "Set a last day" }));

function type(label: RegExp, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

async function pick(placeholder: string, option: string) {
  fireEvent.keyDown(screen.getByPlaceholderText(placeholder), { key: "ArrowDown" });
  fireEvent.click(await screen.findByRole("option", { name: option }));
}

async function pickDay(label: RegExp, name: RegExp) {
  fireEvent.click(screen.getByRole("button", { name: label }));
  const calendar = await screen.findByRole("grid");
  fireEvent.click(within(calendar).getByRole("button", { name }));
}

async function sentInput() {
  save();
  await waitFor(() => expect(createWeeklyGame).toHaveBeenCalledOnce());
  const [owner, input] = vi.mocked(createWeeklyGame).mock.lastCall!;
  expect(owner).toBe("alice");
  return input;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(`${TODAY}T12:00:00Z`) });
  vi.mocked(createWeeklyGame).mockResolvedValue({
    kind: "worked",
    data: { __typename: "CreateGameSeriesResponse" },
  });
  return () => vi.useRealTimers();
});

it("makes a game on the chosen days from today on, and opens the group", async () => {
  open();
  fireEvent.click(day("Thursday"));
  fireEvent.click(day("Tuesday"));

  expect(await sentInput()).toEqual({
    requestId: expect.any(String),
    groupId: "7",
    everyWeeks: 1,
    days: ["TUESDAY", "THURSDAY"],
    firstDay: TODAY,
    startTime: "19:00",
    durationMinutes: 90,
    gameDefaults: { baseball: {} },
  });
  await waitFor(() => expect(replace).toHaveBeenCalledExactlyOnceWith("/group/7"));
});

it("sends everything a person may say about it", async () => {
  open({ sportType: null });
  type(/^Name/, " Thursday run ");
  await pick("Select a sport", "Tennis");
  await pick("Select a format", "Doubles");
  expect(screen.getByLabelText(/Places/)).toHaveValue(4);
  fireEvent.click(day("Thursday"));
  fireEvent.click(screen.getByRole("radio", { name: "Every second week" }));
  await pickDay(/^First day/, /January 9th/);
  pressSwitch();
  await pickDay(/^Last day/, /January 30th/);
  type(/^Time/, "20:30");
  type(/^Length/, "60");
  type(/Places/, "6");
  type(/Where/, "Boston");
  fireEvent.mouseDown(screen.getByRole("option", { name: BOSTON_COMMON_LINE }));
  type(/Court/, "Court 2");

  expect(await sentInput()).toMatchObject({
    name: "Thursday run",
    everyWeeks: 2,
    days: ["THURSDAY"],
    firstDay: "2031-01-09",
    lastDay: "2031-01-30",
    startTime: "20:30",
    durationMinutes: 60,
    places: 6,
    place: { own: { name: "Boston Common" } },
    court: "Court 2",
    gameDefaults: { tennis: { format: "DOUBLES" } },
  });
});

it("opens filled in like the one that ended, without its last day", async () => {
  renderWithMessages(
    <NewWeeklyGame
      group={{ id: "7", sportType: null }}
      ended={mockOpenedWeeklyGame({ everyWeeks: 2, lastDay: "2031-01-16", startTime: "20:30" })}
      today={TODAY}
      firstDay="2031-01-17"
    />,
  );
  expect(day("Thursday")).toBeChecked();
  expect(screen.getByRole("switch", { name: "Set a last day" })).not.toBeChecked();
  fireEvent.click(day("Thursday"));
  fireEvent.click(day("Tuesday"));
  await pickDay(/^First day/, /January 21st/);

  const input = await sentInput();
  expect(input).toEqual({
    requestId: expect.any(String),
    groupId: "7",
    name: "Thursday run",
    everyWeeks: 2,
    days: ["TUESDAY"],
    firstDay: "2031-01-21",
    startTime: "20:30",
    durationMinutes: 90,
    places: 10,
    gameDefaults: { basketball: { format: "FIVE_ON_FIVE", periods: 4 } },
  });
});

it("asks for a day, a time and a length, and sends nothing", async () => {
  open();
  type(/^Time/, "");
  type(/^Length/, "0");
  save();

  await waitFor(() => expect(day("Monday")).toHaveFocus());
  expect(screen.getByRole("group", { name: /^Days/ })).toHaveAccessibleDescription(
    "Choose at least one day.",
  );
  expect(screen.getByLabelText(/^Time/)).toHaveAccessibleDescription("Required");
  expect(screen.getByLabelText(/^Length/)).toHaveAccessibleDescription(
    "Enter a whole number, 1 or more.",
  );
  expect(createWeeklyGame).not.toHaveBeenCalled();
});

it("opens the last day on the first day that was chosen", async () => {
  open();
  await pickDay(/^First day/, /January 9th/);
  pressSwitch();

  expect(screen.getByRole("button", { name: /^Last day/ })).toHaveTextContent("January 9, 2031");
});

it("says that the last day is before the first, until it is taken away again", async () => {
  open();
  fireEvent.click(day("Thursday"));
  pressSwitch();
  await pickDay(/^Last day/, /January 8th/);
  await pickDay(/^First day/, /January 9th/);
  save();
  await waitFor(() =>
    expect(screen.getByRole("button", { name: /^Last day/ })).toHaveAccessibleDescription(
      "The last day can't be before the first.",
    ),
  );
  expect(createWeeklyGame).not.toHaveBeenCalled();

  pressSwitch();
  expect(await sentInput()).not.toHaveProperty("lastDay", expect.anything());
});

it("sends the same again when no answer came, so that only one weekly game is made", async () => {
  vi.mocked(createWeeklyGame).mockResolvedValueOnce({ kind: "failed" });
  open();
  type(/^Name/, "Thursday run");
  fireEvent.click(day("Thursday"));
  save();
  await waitFor(() => expect(toast.add).toHaveBeenCalledOnce());
  await waitFor(() => expect(screen.getByRole("button", { name: "Save" })).toBeEnabled());
  expect(replace).not.toHaveBeenCalled();

  save();
  await waitFor(() => expect(replace).toHaveBeenCalledOnce());
  const [[, first], [, second]] = vi.mocked(createWeeklyGame).mock.calls;
  expect(second).toEqual(first);
});

it("keeps what was entered when the server wants something fixed", async () => {
  vi.mocked(createWeeklyGame).mockResolvedValue({
    kind: "refused",
    error: { __typename: "InputError", reference: "r-1" },
  });
  open();
  type(/^Name/, "Thursday run");
  fireEvent.click(day("Thursday"));
  save();

  expect(await screen.findByRole("alert")).toHaveTextContent("Check the days and the dates.");
  expect(screen.getByLabelText(/^Name/)).toHaveValue("Thursday run");
  expect(day("Thursday")).toBeChecked();
  expect(replace).not.toHaveBeenCalled();
  expect(toast.add).not.toHaveBeenCalled();
});

import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const { push, address } = vi.hoisted(() => ({
  push: vi.fn(),
  address: { search: new URLSearchParams() },
}));

vi.mock("@/i18n/navigation", () => ({
  usePathname: () => "/games",
  useRouter: () => ({ push }),
}));
vi.mock("next/navigation", () => ({ useSearchParams: () => address.search }));

import { GameListControls } from "@/features/find-games/game-list-controls";
import { LatestParamsProvider } from "@/hooks/use-latest-params";
import { renderWithMessages, WithMessages } from "../../helpers/render-with-messages";

const controls = (
  <LatestParamsProvider>
    <GameListControls>the list</GameListControls>
  </LatestParamsProvider>
);

function openAt(search: string) {
  address.search = new URLSearchParams(search);
  return renderWithMessages(controls);
}

function pick(option: HTMLElement) {
  fireEvent.pointerDown(option, { pointerType: "mouse" });
  fireEvent.click(option);
}

async function chooseSport(name: string) {
  fireEvent.click(screen.getAllByRole("combobox")[0]);
  pick(await screen.findByRole("option", { name }));
}

beforeEach(() => {
  address.search = new URLSearchParams();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  push.mockReset();
});

it("names every filter and the sort by its label", () => {
  openAt("");

  expect(screen.getByRole("combobox", { name: "Sport Type" })).toHaveTextContent("All Sports");
  expect(screen.getByRole("button", { name: "From Pick a date" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "To Pick a date" })).toBeInTheDocument();
  expect(screen.getByRole("combobox", { name: "Status" })).toHaveTextContent("All Statuses");
  expect(screen.getByRole("combobox", { name: "Sort" })).toHaveTextContent("Start Date");
});

it.each([
  { search: "myGames=true", chosen: "All" },
  { search: "myGames=true&myGamesFilter=managing", chosen: "Managing" },
  { search: "myGames=true&myGamesFilter=notAnswered", chosen: "Not answered" },
  { search: "myGames=true&myGamesFilter=scoreWaits", chosen: "Score waits for you" },
])("says that $chosen of my games is chosen", ({ search, chosen }) => {
  openAt(search);

  expect(screen.getByRole("button", { pressed: true })).toHaveTextContent(chosen);
});

it("offers every status under one word each, and puts the choice in the address", async () => {
  openAt("");

  fireEvent.click(screen.getAllByRole("combobox")[1]);
  const final = await screen.findByRole("option", { name: "Final" });
  expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual([
    "Upcoming",
    "Live",
    "Final",
    "Cancelled",
  ]);

  pick(final);
  expect(push).toHaveBeenCalledWith("/games?gameStatus=COMPLETE", { scroll: false });
});

it("sorts by start date when the address asks for a distance, which this list does not have", async () => {
  openAt("sortField=DISTANCE");

  const sort = screen.getByRole("combobox", { name: "Sort" });
  expect(sort).toHaveTextContent("Start Date");
  fireEvent.click(sort);
  await screen.findByRole("option", { name: "Status" });
  expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual([
    "Start Date",
    "Status",
  ]);
});

it.each([
  { sortField: "START_DATE", sortDir: "ASC", name: "Oldest First" },
  { sortField: "START_DATE", sortDir: "DESC", name: "Newest First" },
  { sortField: "GAME_STATUS", sortDir: "ASC", name: "Ascending" },
  { sortField: "GAME_STATUS", sortDir: "DESC", name: "Descending" },
])("calls the direction $sortDir of $sortField $name", ({ sortField, sortDir, name }) => {
  openAt(`sortField=${sortField}&sortDir=${sortDir}`);

  expect(screen.getByRole("button", { name })).toBeInTheDocument();
});

it.each([
  {
    choice: "the direction",
    press: () => fireEvent.click(screen.getByTitle("Newest First")),
    address: "/games?myGames=true&sportType=TENNIS&sortDir=ASC",
  },
  {
    choice: "all games",
    press: () => fireEvent.click(screen.getByRole("tab", { name: "All Games" })),
    address: "/games?sportType=TENNIS",
  },
  {
    choice: "the games I manage",
    press: () => fireEvent.click(screen.getByRole("button", { name: "Managing" })),
    address: "/games?myGames=true&sportType=TENNIS&myGamesFilter=managing",
  },
  {
    choice: "Clear Filters",
    press: () => fireEvent.click(screen.getByRole("button", { name: "Clear Filters" })),
    address: "/games?myGames=true",
  },
])("keeps the reader's place when $choice is chosen", ({ press, address }) => {
  openAt("myGames=true&sportType=TENNIS");

  press();

  expect(push).toHaveBeenCalledExactlyOnceWith(address, { scroll: false });
});

it.each([
  { control: "Sport Type", shown: "Tennis" },
  { control: "Status", shown: "Live" },
  { control: "Sort", shown: "Start Date" },
])("reads nothing when the $shown that is shown under $control is chosen", async ({ control, shown }) => {
  openAt("sportType=TENNIS&gameStatus=IN_PROGRESS");

  fireEvent.click(screen.getByRole("combobox", { name: control }));
  pick(await screen.findByRole("option", { name: shown }));

  await waitFor(() => expect(screen.queryByRole("option")).not.toBeInTheDocument());
  expect(push).not.toHaveBeenCalled();
});

it("adds a choice to those whose list is still loading, and shows them all", async () => {
  const listArrives = Promise.withResolvers<void>();
  push.mockReturnValue(listArrives.promise);
  openAt("sportType=SOCCER");

  await chooseSport("Tennis");
  await chooseSport("Soccer");
  fireEvent.click(screen.getByTitle("Newest First"));
  fireEvent.click(screen.getByTitle("Oldest First"));
  fireEvent.click(screen.getByRole("tab", { name: "My Games" }));
  fireEvent.click(screen.getByRole("button", { name: "Managing" }));

  expect(push.mock.calls.map(([opened]) => opened)).toEqual([
    "/games?sportType=TENNIS",
    "/games?sportType=SOCCER",
    "/games?sportType=SOCCER&sortDir=ASC",
    "/games?sportType=SOCCER&sortDir=DESC",
    "/games?sportType=SOCCER&sortDir=DESC&myGames=true",
    "/games?sportType=SOCCER&sortDir=DESC&myGames=true&myGamesFilter=managing",
  ]);
  expect(screen.getByRole("tab", { name: "My Games" })).toHaveAttribute("aria-selected", "true");

  await act(async () => listArrives.resolve());
  expect(screen.getByRole("tab", { name: "All Games" })).toHaveAttribute("aria-selected", "true");
});

it("moves the focus to the heading of the filters when Clear Filters goes away", async () => {
  const listArrives = Promise.withResolvers<void>();
  push.mockReturnValue(listArrives.promise);
  openAt("sportType=TENNIS");
  const clear = screen.getByRole("button", { name: "Clear Filters" });
  clear.focus();

  fireEvent.click(clear);

  expect(clear).not.toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Filters" })).toHaveFocus();
  await act(async () => listArrives.resolve());
});

it.each([
  { answer: "at once", after: 299, said: "" },
  { answer: "slowly", after: 300, said: "Loading…" },
])("says '$said' once while a list that comes $answer is loading", async ({ after, said }) => {
  vi.useFakeTimers();
  const listArrives = Promise.withResolvers<void>();
  push.mockReturnValue(listArrives.promise);
  openAt("sportType=TENNIS");

  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Clear Filters" })));
  await act(async () => fireEvent.click(screen.getByTitle("Newest First")));
  act(() => vi.advanceTimersByTime(after));
  expect(screen.getByRole("status").textContent).toBe(said);
  expect(screen.getByText("the list")).toHaveAttribute("aria-busy", String(said !== ""));

  await act(async () => listArrives.resolve());
  act(() => vi.runAllTimers());
  expect(screen.getByRole("status").textContent).toBe("");
  expect(screen.getByText("the list")).toHaveAttribute("aria-busy", "false");
});

it.each([
  { field: "startAfter", label: "From", moment: "2026-07-04T04:00:00.000Z", edge: "start" },
  { field: "startBefore", label: "To", moment: "2026-07-05T03:59:59.999Z", edge: "end" },
])("sends the $edge of the picked day as $field, and shows that day", async ({ field, label, moment }) => {
  vi.stubEnv("TZ", "America/New_York");
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-07-10T16:00:00Z") });
  const { unmount } = openAt("");

  fireEvent.click(screen.getByRole("button", { name: `${label} Pick a date` }));
  fireEvent.click(await screen.findByRole("button", { name: /July 4th, 2026/ }));

  const search = new URLSearchParams({ [field]: moment }).toString();
  expect(push).toHaveBeenCalledWith(`/games?${search}`, { scroll: false });
  unmount();

  address.search = new URLSearchParams(search);
  expect(renderToString(<WithMessages>{controls}</WithMessages>)).not.toContain("2026");
  openAt(search);
  vi.setSystemTime(new Date("2026-09-10T16:00:00Z"));
  fireEvent.click(screen.getByRole("button", { name: `${label} July 4, 2026` }));
  const chosenDay = await screen.findByRole("button", { name: /July 4th, 2026, selected/ });
  await waitFor(() => expect(chosenDay).toHaveFocus());
});

it("opens the calendar with the focus on a day, which the arrow keys move", async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-07-10T16:00:00Z") });
  openAt("");

  fireEvent.click(screen.getByRole("button", { name: "From Pick a date" }));
  const today = await screen.findByRole("button", { name: /July 10th, 2026/ });
  await waitFor(() => expect(today).toHaveFocus());
  fireEvent.keyDown(today, { key: "ArrowDown" });

  expect(screen.getByRole("button", { name: /July 17th, 2026/ })).toHaveFocus();
});

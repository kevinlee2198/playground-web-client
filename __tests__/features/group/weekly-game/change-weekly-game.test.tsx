import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import {
  mockOpenedWeeklyGame,
  mockTouchedGame,
} from "../../../../tests/fixtures/mock-data/weekly-games";
import { BOSTON_COMMON_LINE, bostonCommon } from "../../../helpers/location-search";
import { renderWithMessages } from "../../../helpers/render-with-messages";

const { replace } = vi.hoisted(() => ({ replace: vi.fn() }));

vi.mock("@/features/group/weekly-game/actions", () => ({ changeWeeklyGame: vi.fn() }));
vi.mock("@/components/auth/page-person", () => ({ usePageSubject: () => "alice" }));
vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn() } }));
vi.mock("@/i18n/navigation", () => ({ useRouter: () => ({ replace, refresh: vi.fn() }) }));
vi.mock(
  "@/components/location/use-location-search",
  () => import("../../../helpers/location-search"),
);

import { toast } from "@/components/ui/toast";
import { changeWeeklyGame } from "@/features/group/weekly-game/actions";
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

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(changeWeeklyGame).mockResolvedValue({
    kind: "worked",
    data: { __typename: "UpdateGameSeriesResponse" },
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
  expect(screen.queryByLabelText(/^(First|Last) day/)).not.toBeInTheDocument();
});

it("sends only what was changed, and opens the group", async () => {
  open();
  type(/^Time/, "20:30");

  expect(await sentInput()).toEqual({ seriesId: "series-1", startTime: "20:30" });
  await waitFor(() => expect(replace).toHaveBeenCalledExactlyOnceWith("/group/7"));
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

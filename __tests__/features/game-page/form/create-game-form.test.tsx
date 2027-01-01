import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import type { ComponentProps } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { SportType } from "@/graphql/enums.generated";
import type { GameSportInput } from "@/graphql/inputs.generated";
import { getRules } from "@/features/game/game-rules";
import { sundayTennis, tuesdayHoops } from "../../../../tests/fixtures/mock-data/groups";
import { mockVenue } from "../../../../tests/fixtures/mock-data/venue";
import {
  BOSTON_COMMON_LINE,
  bostonCommon,
  found,
  searchAnswers,
  searchedNear,
} from "../../../helpers/location-search";
import { pickOption } from "../../../helpers/pick-option";
import { renderWithMessages, WithMessages } from "../../../helpers/render-with-messages";

const { mockCreateGame, push } = vi.hoisted(() => ({
  mockCreateGame: vi.fn(),
  push: vi.fn(),
}));

vi.mock("@/features/game-page/actions", () => ({ createGame: mockCreateGame }));
vi.mock("@/components/auth/page-person", () => ({ usePageSubject: () => "alice" }));
vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn() } }));
vi.mock("@/i18n/navigation", () => ({
  Link: (props: ComponentProps<"a">) => <a {...props} />,
  useRouter: () => ({ push }),
}));
vi.mock(
  "@/components/location/use-location-search",
  () => import("../../../helpers/location-search"),
);

const { readGroupsToAddTo } = vi.hoisted(() => ({ readGroupsToAddTo: vi.fn() }));
vi.mock("@/features/game-page/reads/read-groups-to-add-to", () => ({ readGroupsToAddTo }));

import { CreateGameForm } from "@/features/game-page/form/create-game-form";
import { toast } from "@/components/ui/toast";

function renderForm(props: Partial<Parameters<typeof CreateGameForm>[0]> = {}) {
  return renderWithMessages(<CreateGameForm startDate={new Date()} groups={[]} {...props} />);
}

async function choose(placeholder: string, option: string) {
  fireEvent.keyDown(await screen.findByPlaceholderText(placeholder), {
    key: "ArrowDown",
  });
  fireEvent.click(await screen.findByRole("option", { name: option }));
}

function openRules() {
  fireEvent.click(screen.getByRole("button", { name: "Game Rules" }));
}

function type(label: RegExp, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function pickBostonCommon() {
  type(/Where/, "Boston");
  fireEvent.mouseDown(screen.getByRole("option", { name: BOSTON_COMMON_LINE }));
}

function flip(name: string) {
  fireEvent.click(screen.getByRole("switch", { name }));
}

function pressCreate() {
  fireEvent.click(screen.getByRole("button", { name: "Create Game" }));
}

async function createdInput() {
  pressCreate();
  await waitFor(() => expect(mockCreateGame).toHaveBeenCalledTimes(1));
  const [owner, input] = mockCreateGame.mock.calls[0];
  expect(owner).toBe("alice");
  return input;
}

beforeEach(() => {
  mockCreateGame.mockReset().mockResolvedValue({
    kind: "worked",
    data: { __typename: "CreateGameResponse", game: { id: "1" } },
  });
  push.mockReset();
  vi.mocked(toast.add).mockReset();
});

describe("CreateGameForm", () => {
  const GAMES: Record<
    SportType,
    { name: string; format?: string; fill: () => void | Promise<void>; sport: GameSportInput }
  > = {
    BASEBALL: {
      name: "Baseball",
      fill: () => type(/innings/i, "7"),
      sport: { baseball: { innings: 7 } },
    },
    BASKETBALL: {
      name: "Basketball",
      format: "3v3",
      fill: () => type(/periods/i, "2"),
      sport: { basketball: { format: "THREE_ON_THREE", periods: 2 } },
    },
    FOOTBALL: {
      name: "Football",
      format: "Flag Football",
      fill: () => type(/periods/i, "4"),
      sport: { football: { format: "FLAG_FOOTBALL", periods: 4 } },
    },
    TENNIS: {
      name: "Tennis",
      format: "Doubles",
      fill: async () => {
        await pickOption("Best Of", "5");
        flip("Tiebreak in Final Set");
      },
      sport: { tennis: { format: "DOUBLES", bestOf: 5, tiebreakFinalSet: true } },
    },
    PICKLEBALL: {
      name: "Pickleball",
      format: "Singles",
      fill: async () => {
        await pickOption("Best Of", "1");
        await pickOption("Points Per Game", "15");
        await pickOption("Scoring Type", "Rally scoring");
        flip("Win by Two");
      },
      sport: {
        pickleball: {
          format: "SINGLES",
          bestOf: 1,
          pointsPerGame: 15,
          winByTwo: true,
          scoringType: "RALLY",
        },
      },
    },
    VOLLEYBALL: {
      name: "Volleyball",
      format: "Beach",
      fill: async () => {
        await pickOption("Best Of", "3");
        type(/points per set/i, "99");
        type(/points per final set/i, "1");
        flip("Win by Two");
      },
      sport: {
        volleyball: {
          format: "BEACH",
          bestOf: 3,
          pointsPerSet: 99,
          pointsPerFinalSet: 1,
          winByTwo: true,
        },
      },
    },
    SOCCER: {
      name: "Soccer",
      format: "7v7",
      fill: () => {
        type(/number of periods/i, "2");
        type(/minutes per period/i, "25");
      },
      sport: { soccer: { format: "SEVEN_ON_SEVEN", periods: 2, minutesPerPeriod: 25 } },
    },
  };

  it.each(Object.values(SportType))("sends every value of a %s game", async (sportType) => {
    const { name, format, fill, sport } = GAMES[sportType];
    renderForm();
    await choose("Select a sport", name);
    if (format) await choose("Select a format", format);
    openRules();
    await fill();

    expect(await createdInput()).toEqual({
      requestId: expect.any(String),
      localStart: expect.any(String),
      timeZone: "America/New_York",
      visibility: "PUBLIC",
      statEntryMode: "OPEN",
      places: { Singles: 2, Doubles: 4 }[format ?? ""],
      sport,
    });
  });

  it("offers a game of nobody's four choices of who can see it, and sends the link", async () => {
    renderForm();
    const audience = within(screen.getByRole("radiogroup", { name: "Who can see this" }));
    expect(audience.getAllByRole("radio")).toEqual(
      [
        "Everyone",
        "Everyone, joining by invitation",
        "Anyone with the link",
        "Only the people in this game",
      ].map((name) => audience.getByRole("radio", { name })),
    );
    expect(audience.getByRole("radio", { name: "Everyone" })).toBeChecked();

    fireEvent.click(audience.getByRole("radio", { name: "Anyone with the link" }));
    await choose("Select a sport", "Baseball");
    expect(await createdInput()).toMatchObject({ visibility: "LINK" });
  });

  it("suggests the places of singles and doubles until the person typed a number", async () => {
    renderForm();
    const places = screen.getByRole("spinbutton", { name: "Places" });
    expect(places).toHaveAttribute("placeholder", "No limit");

    await choose("Select a sport", "Tennis");
    await choose("Select a format", "Singles");
    expect(places).toHaveValue(2);
    await choose("Select a sport", "Baseball");
    expect(places).toHaveValue(null);

    type(/Places/, "6");
    await choose("Select a sport", "Tennis");
    await choose("Select a format", "Doubles");
    expect(places).toHaveValue(6);
    expect(await createdInput()).toMatchObject({ places: 6 });
  });

  it("sends no limit once a suggested number was cleared", async () => {
    renderForm();
    await choose("Select a sport", "Tennis");
    await choose("Select a format", "Singles");
    type(/Places/, "");
    expect((await createdInput()).places).toBeUndefined();
  });

  it.each<[string, string, [string, string][]]>([
    ["Tennis", "Singles", [["Best Of", "3"]]],
    [
      "Pickleball",
      "Singles",
      [
        ["Best Of", "1"],
        ["Points Per Game", "11"],
        ["Scoring Type", "Side-out scoring"],
      ],
    ],
    ["Volleyball", "Beach", [["Best Of", "5"]]],
  ])("leaves out the choices of a %s game that were taken back", async (sport, format, choices) => {
    renderForm();
    await choose("Select a sport", sport);
    await choose("Select a format", format);
    openRules();
    for (const [list, choice] of choices) {
      const field = screen.getByRole("combobox", { name: list });
      expect(field).toHaveTextContent("Not set");
      await pickOption(list, choice);
      expect(field).toHaveTextContent(choice);
      await pickOption(list, "Not set");
      expect(field).toHaveTextContent("Not set");
    }

    const { sport: sent } = await createdInput();
    expect(Object.values(sent)).toEqual([{ format: expect.any(String) }]);
  });

  it.each(Object.values(SportType))("promises no number that nobody typed for a %s game", async (sportType) => {
    renderForm();
    await choose("Select a sport", GAMES[sportType].name);
    openRules();

    const numbers = screen
      .queryAllByRole("spinbutton")
      .filter((number) => number !== screen.getByLabelText("Places"));
    expect(numbers).toHaveLength(getRules(sportType).filter(({ kind }) => kind === "number").length);
    for (const number of numbers) expect(number).not.toHaveAttribute("placeholder");
  });

  it("sends the name, the address and the point of the picked place, and the court", async () => {
    renderForm();
    await choose("Select a sport", "Baseball");
    expect(screen.queryByLabelText("Court or field")).not.toBeInTheDocument();
    pickBostonCommon();
    type(/Court or field/, "Court 3");

    expect(await createdInput()).toMatchObject({ place: { own: bostonCommon }, court: "Court 3" });
  });

  it.each([
    ["a venue by its id", { venue: { id: "7" }, mapPlaceId: null }, { venueId: "7" }],
    [
      "a place of the map that may become a venue as the map's",
      { venue: null, mapPlaceId: "map-1" },
      { map: { mapPlaceId: "map-1", place: bostonCommon } },
    ],
  ])("sends %s, and does not call it an address to hide", async (_what, kind, sent) => {
    searchAnswers({ answer: found([{ ...bostonCommon, ...kind }]) });
    onTestFinished(() => searchAnswers());
    renderForm();
    await choose("Select a sport", "Baseball");
    pickBostonCommon();
    expect(screen.getByLabelText(/Where/)).not.toHaveAccessibleDescription();

    expect(await createdInput()).toMatchObject({ place: sent });
  });

  it("opens with the venue the game was asked for at, and sends it", async () => {
    renderForm({ venue: mockVenue() });
    expect(screen.getByLabelText(/Where/)).toHaveValue(
      "Riverside Park, 1 River Road, Springfield, IL, 62701, US",
    );
    expect(screen.getByLabelText(/Where/)).not.toHaveAccessibleDescription();
    type(/Court or field/, "Court 3");
    await choose("Select a sport", "Baseball");

    expect(await createdInput()).toMatchObject({ place: { venueId: "9" }, court: "Court 3" });
  });

  it("prefers places near the person, looked up only once the place field is used", async () => {
    const lookUp = vi.fn<typeof fetch>(async () =>
      Response.json({ latitude: 42.36, longitude: -71.06, locationName: "Boston" }),
    );
    vi.stubGlobal("fetch", lookUp);
    onTestFinished(() => {
      vi.unstubAllGlobals();
    });
    renderForm();
    expect(searchedNear).toHaveBeenLastCalledWith(null);
    expect(lookUp).not.toHaveBeenCalled();

    fireEvent.focus(screen.getByLabelText(/Where/));

    await waitFor(() =>
      expect(searchedNear).toHaveBeenLastCalledWith({ latitude: 42.36, longitude: -71.06 }),
    );
  });

  it("sends the text left in the place field as it was typed", async () => {
    renderForm();
    await choose("Select a sport", "Baseball");
    type(/Where/, "Mike's garage");

    const { place, court } = await createdInput();
    expect(place).toEqual({ own: { name: "Mike's garage" } });
    expect(court).toBeUndefined();
  });

  it("sends no court once the place was taken away", async () => {
    renderForm();
    await choose("Select a sport", "Baseball");
    pickBostonCommon();
    type(/Court or field/, "Court 3");
    fireEvent.click(screen.getByRole("button", { name: "Clear location" }));

    const { place, court } = await createdInput();
    expect(place).toBeUndefined();
    expect(court).toBeUndefined();
  });

  it("sends the start as it was typed, with the device's zone", async () => {
    renderForm({ startDate: new Date("2026-07-04T16:20:00Z") });
    await choose("Select a sport", "Baseball");
    fireEvent.click(screen.getByRole("button", { name: /July 4, 2026 at 12:20 PM/ }));
    type(/Start Time/, "19:00");

    expect(await createdInput()).toMatchObject({
      localStart: "2026-07-04T19:00",
      timeZone: "America/New_York",
    });
  });

  it("sends UTC when the device does not know its zone", async () => {
    vi.spyOn(Intl.DateTimeFormat.prototype, "resolvedOptions").mockReturnValue({
      timeZone: "Etc/Unknown",
    } as Intl.ResolvedDateTimeFormatOptions);
    onTestFinished(() => {
      vi.restoreAllMocks();
    });
    renderForm({ startDate: new Date("2026-07-04T16:20:00Z") });
    await choose("Select a sport", "Baseball");

    expect(await createdInput()).toMatchObject({
      localStart: "2026-07-04T16:20",
      timeZone: "UTC",
    });
  });

  it("opens the created game, without a message", async () => {
    renderForm();
    await choose("Select a sport", "Baseball");
    await createdInput();

    await waitFor(() => expect(push).toHaveBeenCalledExactlyOnceWith("/game/1"));
    expect(toast.add).not.toHaveBeenCalled();
  });

  it("keeps the entries and the request id after a failure", async () => {
    mockCreateGame.mockResolvedValueOnce({ kind: "failed" });
    renderForm();
    await choose("Select a sport", "Baseball");
    openRules();
    type(/innings/i, "7");
    const first = await createdInput();
    await waitFor(() =>
      expect(toast.add).toHaveBeenCalledExactlyOnceWith({
        title: "Something went wrong. Try again.",
        type: "error",
      }),
    );
    expect(push).not.toHaveBeenCalled();
    expect(screen.getByLabelText(/innings/i)).toHaveValue(7);

    fireEvent.click(await screen.findByRole("button", { name: "Create Game" }));

    await waitFor(() => expect(mockCreateGame).toHaveBeenCalledTimes(2));
    expect(first.requestId).toEqual(expect.any(String));
    expect(mockCreateGame.mock.calls[1][1]).toEqual(first);
  });

  it("says what to check when the server cannot use what was entered, and sends it again", async () => {
    mockCreateGame.mockResolvedValueOnce({
      kind: "refused",
      error: { __typename: "InputError", reference: "reference-1" },
    });
    renderForm();
    await choose("Select a sport", "Baseball");
    const first = await createdInput();

    expect(await screen.findByRole("alert")).toHaveTextContent("Check the date and time.");
    expect(toast.add).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();

    pressCreate();
    await waitFor(() => expect(push).toHaveBeenCalledOnce());
    expect(mockCreateGame.mock.calls[1][1]).toEqual(first);
  });

  it("opens nothing and changes nothing while it is being sent, and leaves the keyboard where it is", async () => {
    const answer = Promise.withResolvers<{ kind: "failed" }>();
    mockCreateGame.mockReturnValue(answer.promise);
    renderForm();
    await choose("Select a sport", "Pickleball");
    await choose("Select a format", "Singles");
    openRules();
    await createdInput();

    const list = (name: RegExp | string) => screen.getByRole("combobox", { name });
    for (const opener of [
      list(/^Sport/),
      list(/^Format/),
      screen.getByRole("button", { name: /^Start Date/ }),
      list("Best Of"),
    ]) {
      opener.focus();
      expect.soft(opener).toHaveFocus();
      fireEvent.click(opener);
      fireEvent.keyDown(opener, { key: "ArrowDown" });
      await act(async () => {});
      expect.soft(opener).toHaveAttribute("aria-expanded", "false");
      expect.soft(opener).toHaveFocus();
    }
    const winByTwo = screen.getByRole("switch", { name: "Win by Two" });
    winByTwo.focus();
    flip("Win by Two");
    expect.soft(winByTwo).toHaveFocus();
    expect.soft(winByTwo).not.toBeChecked();

    await act(async () => answer.resolve({ kind: "failed" }));
    fireEvent.click(list("Best Of"));
    expect(await screen.findByRole("option", { name: "3" })).toBeInTheDocument();
  });

  it("a new form has another request id", async () => {
    async function requestIdOfANewForm() {
      mockCreateGame.mockClear();
      const { unmount } = renderForm();
      await choose("Select a sport", "Baseball");
      const { requestId } = await createdInput();
      unmount();
      return requestId;
    }

    const first = await requestIdOfANewForm();
    const second = await requestIdOfANewForm();

    expect(first).toEqual(expect.any(String));
    expect(second).toEqual(expect.any(String));
    expect(second).not.toBe(first);
  });
});

describe("CreateGameForm with a start that lies in the past", () => {
  const asked = () => screen.queryByRole("link", { name: "Add it as a played game" });

  function openAt(startDate: string, now: string) {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date(now) });
    onTestFinished(() => {
      vi.useRealTimers();
    });
    renderForm({ startDate: new Date(startDate) });
    fireEvent.click(screen.getByRole("button", { name: /^Start Date/ }));
  }

  it("leads to the played game with the sport, the format and the day, and can still be planned", async () => {
    openAt("2026-07-04T16:20:00Z", "2026-07-04T16:20:00Z");
    type(/Start Time/, "19:00");
    expect(asked()).not.toBeInTheDocument();
    type(/Start Time/, "08:00");
    expect(asked()).toHaveAttribute("href", "/game/played?day=2026-07-04");
    expect(asked()!.closest("[role=status]")).toHaveTextContent(
      "That time has passed. Add it as a played game",
    );

    await choose("Select a sport", "Basketball");
    await choose("Select a format", "3v3");
    expect(asked()).toHaveAttribute(
      "href",
      "/game/played?day=2026-07-04&sport=BASKETBALL&format=THREE_ON_THREE",
    );
    expect(await createdInput()).toMatchObject({ localStart: "2026-07-04T08:00" });
  });

  it("says nothing about the start it opened with, however long the form is open", () => {
    openAt("2026-07-04T16:20:00Z", "2026-07-04T17:00:00Z");

    expect(asked()).not.toBeInTheDocument();
  });
});

describe("CreateGameForm with something missing or wrong", () => {
  const NUMBER = "Enter a whole number from 1 to 99.";

  it("asks for the sport when nothing was chosen", async () => {
    renderForm();
    pressCreate();

    expect(await screen.findByRole("alert")).toHaveTextContent("Select a sport");
    const sport = screen.getByRole("combobox", { name: /^Sport/ });
    expect(sport).toHaveFocus();
    expect(sport).toHaveAccessibleDescription("Select a sport");
    expect(mockCreateGame).not.toHaveBeenCalled();
  });

  it.each(["0", "2.5", "-1"])("does not send %s places", async (places) => {
    renderForm();
    await choose("Select a sport", "Baseball");
    type(/Places/, places);
    pressCreate();

    expect(await screen.findByRole("alert")).toHaveTextContent("Enter a whole number, 1 or more.");
    expect(screen.getByLabelText("Places")).toHaveFocus();
    expect(mockCreateGame).not.toHaveBeenCalled();
  });

  it("asks for the format only once Create was pressed, and keeps the rest", async () => {
    renderForm();
    fireEvent.click(screen.getByRole("radio", { name: "Only the people in this game" }));
    await choose("Select a sport", "Volleyball");
    expect(screen.queryByRole("alert")).toBeNull();
    pressCreate();

    expect(await screen.findByRole("alert")).toHaveTextContent("Select a format");
    expect(screen.getByRole("combobox", { name: /^Format/ })).toHaveFocus();
    expect(screen.getByRole("button", { name: "Game Rules" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    expect(mockCreateGame).not.toHaveBeenCalled();

    await choose("Select a format", "Beach");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(await createdInput()).toMatchObject({
      visibility: "PRIVATE",
      sport: { volleyball: { format: "BEACH" } },
    });
  });

  it.each(["0", "2.5", "100"])("opens the folded options for %s innings", async (innings) => {
    renderForm();
    await choose("Select a sport", "Baseball");
    openRules();
    type(/innings/i, innings);
    openRules();
    const options = screen.getByRole("button", { name: "Game Rules" });
    expect(options).toHaveAttribute("aria-expanded", "false");
    pressCreate();

    expect(await screen.findByRole("alert")).toHaveTextContent(NUMBER);
    expect(options).toHaveAttribute("aria-expanded", "true");
    const field = screen.getByRole("spinbutton", { name: "Number of Innings" });
    expect(field).toHaveFocus();
    expect(field).toHaveValue(Number(innings));
    expect(field).toHaveAccessibleDescription(NUMBER);
    expect(mockCreateGame).not.toHaveBeenCalled();

    type(/innings/i, "7");
    expect(screen.queryByRole("alert")).toBeNull();
    expect((await createdInput()).sport).toEqual({ baseball: { innings: 7 } });
  });

  it("says both when the format is missing and a number is wrong", async () => {
    renderForm();
    await choose("Select a sport", "Basketball");
    openRules();
    type(/periods/i, "2.5");
    pressCreate();

    const complaints = await screen.findAllByRole("alert");
    expect(complaints.map(({ textContent }) => textContent)).toEqual(["Select a format", NUMBER]);
    expect(screen.getByRole("combobox", { name: /^Format/ })).toHaveFocus();
  });

  it("does not send text that is not a number as if nothing was typed", async () => {
    renderForm();
    await choose("Select a sport", "Baseball");
    openRules();
    type(/innings/i, "7");
    const field = screen.getByLabelText(/innings/i);
    Object.defineProperty(field, "validity", { value: { badInput: true } });
    type(/innings/i, "");
    pressCreate();

    expect(await screen.findByRole("alert")).toHaveTextContent(NUMBER);
    expect(mockCreateGame).not.toHaveBeenCalled();
  });
});

describe("CreateGameForm after the sport was changed", () => {
  it("leaves out the old sport's settings and keeps the rest", async () => {
    renderForm();
    fireEvent.click(screen.getByRole("radio", { name: "Only the people in this game" }));
    pickBostonCommon();
    await choose("Select a sport", "Pickleball");
    openRules();
    await pickOption("Best Of", "3");
    flip("Win by Two");
    await choose("Select a sport", "Volleyball");
    await choose("Select a format", "Beach");

    const input = await createdInput();
    expect(input).toMatchObject({ visibility: "PRIVATE", place: { own: bostonCommon } });
    expect(input.sport).toEqual({ volleyball: { format: "BEACH" } });
  });

  it("asks for the new sport's format and leaves out a number both sports have", async () => {
    renderForm();
    await choose("Select a sport", "Basketball");
    await choose("Select a format", "3v3");
    openRules();
    type(/periods/i, "2");
    await choose("Select a sport", "Football");
    pressCreate();

    expect(await screen.findByRole("alert")).toHaveTextContent("Select a format");
    expect(mockCreateGame).not.toHaveBeenCalled();
    await choose("Select a format", "Flag Football");
    expect((await createdInput()).sport).toEqual({ football: { format: "FLAG_FOOTBALL" } });
  });

  it("does not complain about a number of the old sport that the new one also has", async () => {
    renderForm();
    await choose("Select a sport", "Basketball");
    await choose("Select a format", "3v3");
    openRules();
    type(/periods/i, "0");
    pressCreate();
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    await choose("Select a sport", "Football");

    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByLabelText(/periods/i)).not.toHaveAttribute("aria-invalid");
  });

  it("leaves out a choice that the new sport does not offer", async () => {
    renderForm();
    await choose("Select a sport", "Pickleball");
    openRules();
    await pickOption("Best Of", "1");
    await choose("Select a sport", "Tennis");
    await choose("Select a format", "Singles");
    expect(screen.getByRole("combobox", { name: "Best Of" })).toHaveTextContent("Not set");

    expect((await createdInput()).sport).toEqual({ tennis: { format: "SINGLES" } });
  });

  it("empties a number, also for when the old sport is chosen again", async () => {
    renderForm();
    await choose("Select a sport", "Baseball");
    openRules();
    type(/innings/i, "7");
    await choose("Select a sport", "Tennis");
    await choose("Select a sport", "Baseball");

    expect(screen.getByLabelText(/innings/i)).toHaveValue(null);
    expect((await createdInput()).sport).toEqual({ baseball: {} });
  });

  it("keeps the settings when the same sport was chosen again", async () => {
    renderForm();
    await choose("Select a sport", "Baseball");
    openRules();
    type(/innings/i, "7");
    await choose("Select a sport", "Baseball");

    expect((await createdInput()).sport).toEqual({ baseball: { innings: 7 } });
  });

  it("is not stopped by a wrong number of the old sport", async () => {
    renderForm();
    await choose("Select a sport", "Baseball");
    openRules();
    type(/innings/i, "0");
    pressCreate();
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    await choose("Select a sport", "Basketball");
    await choose("Select a format", "3v3");

    expect((await createdInput()).sport).toEqual({ basketball: { format: "THREE_ON_THREE" } });
  });
});

describe("CreateGameForm's group", () => {
  const NO_LONGER = "You can no longer add games to this group.";
  const groups = [tuesdayHoops, sundayTennis];
  const group = () => screen.queryByRole("combobox", { name: "Group" });
  const audience = () => screen.queryByRole("radiogroup", { name: "Who can see this" });
  const chosen = (name: string) => screen.getByRole("radio", { name });

  it("is not asked of somebody who has none to add a game to", () => {
    renderForm();

    expect(group()).toBeNull();
  });

  it("is None at first, and offers None and each group", async () => {
    renderForm({ groups });
    expect(group()).toHaveTextContent("None");
    expect(chosen("Everyone")).toBeChecked();

    fireEvent.click(group()!);
    const options = await screen.findAllByRole("option");
    expect(options.map((option) => option.textContent)).toEqual([
      "None",
      "Tuesday Hoops",
      "Sunday Tennis",
    ]);
  });

  it("leaves a member no choice of who can see the game, and sends none", async () => {
    renderForm({ groups });
    fireEvent.click(chosen("Everyone"));
    await pickOption("Group", "Tuesday Hoops");
    expect(audience()).toBeNull();
    expect(screen.getByText("Who can see this: Only Tuesday Hoops")).toBeInTheDocument();
    await choose("Select a sport", "Baseball");

    const input = await createdInput();
    expect(input.groupId).toBe("group-1");
    expect(input.visibility).toBeUndefined();
  });

  it("offers its admin to open the game to others, and starts with only the group", async () => {
    renderForm({ groups });
    await pickOption("Group", "Sunday Tennis");
    const choices = within(audience()!).getAllByRole("radio");
    expect(choices).toEqual(
      ["Only Sunday Tennis", "Anyone with the link", "Everyone"].map(chosen),
    );
    expect(chosen("Only Sunday Tennis")).toBeChecked();
    fireEvent.click(chosen("Anyone with the link"));
    await choose("Select a sport", "Baseball");

    expect(await createdInput()).toMatchObject({ groupId: "group-2", visibility: "LINK" });
  });

  it("taken back gives the choices of a game of no group again, and sends no group", async () => {
    renderForm({ groups });
    fireEvent.click(chosen("Everyone, joining by invitation"));
    await pickOption("Group", "Sunday Tennis");
    expect(chosen("Only Sunday Tennis")).toBeChecked();
    await pickOption("Group", "None");
    expect(chosen("Everyone, joining by invitation")).toBeChecked();
    await choose("Select a sport", "Baseball");

    const input = await createdInput();
    expect(input.groupId).toBeUndefined();
    expect(input.visibility).toBe("PROTECTED");
  });

  it("can be read again when the page could not read the groups, and what was entered stays", async () => {
    readGroupsToAddTo
      .mockResolvedValueOnce({ kind: "failed" })
      .mockResolvedValueOnce({ kind: "loaded", data: groups });
    const startDate = new Date();
    const { rerender } = renderForm({ startDate, groups });
    type(/Places/, "12");
    rerender(<CreateGameForm startDate={startDate} groups={null} />);
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));

    await waitFor(() => expect(group()).toHaveTextContent("None"));
    expect(screen.getByLabelText("Places")).toHaveValue(12);
  });

  it("is chosen already when the form was opened from it", async () => {
    renderForm({ groups, openedFrom: tuesdayHoops });
    expect(group()).toHaveTextContent("Tuesday Hoops");
    await choose("Select a sport", "Baseball");

    expect(await createdInput()).toMatchObject({ groupId: "group-1" });
  });

  it("is the one of the address when only the field could read the groups, and is read again after a refusal", async () => {
    mockCreateGame.mockResolvedValueOnce({
      kind: "refused",
      error: { __typename: "RefusedError", reference: "reference-1" },
    });
    readGroupsToAddTo
      .mockResolvedValueOnce({ kind: "loaded", data: groups })
      .mockResolvedValueOnce({ kind: "loaded", data: [sundayTennis] });
    renderForm({ groups: null, askedGroupId: "group-1" });
    await waitFor(() => expect(group()).toHaveTextContent("Tuesday Hoops"));
    await choose("Select a sport", "Baseball");

    expect(await createdInput()).toMatchObject({ groupId: "group-1" });
    expect(await screen.findByText(NO_LONGER)).toBeInTheDocument();
  });

  it("is not chosen for a person who has taken it back", async () => {
    readGroupsToAddTo.mockResolvedValue({ kind: "loaded", data: groups });
    const props = { startDate: new Date(), askedGroupId: "group-1" };
    const { rerender } = renderForm({ ...props, groups, openedFrom: tuesdayHoops });
    await pickOption("Group", "None");
    rerender(<CreateGameForm {...props} groups={null} />);
    await waitFor(() => expect(readGroupsToAddTo).toHaveBeenCalled());

    expect(await screen.findByRole("combobox", { name: "Group" })).toHaveTextContent("None");
  });

  it("stays chosen after a refusal, also when it is no longer among the person's groups", async () => {
    mockCreateGame.mockResolvedValueOnce({
      kind: "refused",
      error: { __typename: "RefusedError", reference: "reference-1" },
    });
    const startDate = new Date();
    const { rerender } = renderForm({ startDate, groups });
    await pickOption("Group", "Tuesday Hoops");
    await choose("Select a sport", "Baseball");
    const first = await createdInput();
    await waitFor(() => expect(toast.add).toHaveBeenCalledOnce());
    expect(screen.queryByText(NO_LONGER)).toBeNull();
    const readOut = screen.getAllByRole("status");

    rerender(<CreateGameForm startDate={startDate} groups={[]} />);
    expect(group()).toHaveTextContent("Tuesday Hoops");
    expect(group()).toHaveAccessibleDescription(NO_LONGER);
    expect(readOut).toContain(screen.getByText(NO_LONGER).closest("[role=status]"));
    fireEvent.click(await screen.findByRole("button", { name: "Create Game" }));
    await waitFor(() => expect(mockCreateGame).toHaveBeenCalledTimes(2));
    expect(mockCreateGame.mock.calls[1][1]).toEqual(first);
  });

  it("gives way to another group once it takes no more games, and is then no longer offered", async () => {
    renderForm({ groups: [sundayTennis], openedFrom: tuesdayHoops });
    expect(screen.getByText(NO_LONGER)).toBeInTheDocument();
    await pickOption("Group", "Sunday Tennis");

    await waitFor(() => expect(screen.queryByRole("listbox")).toBeNull());
    expect(group()).toHaveTextContent("Sunday Tennis");
    expect(screen.queryByText(NO_LONGER)).toBeNull();
    fireEvent.click(group()!);
    const options = await screen.findAllByRole("option");
    expect(options.map((option) => option.textContent)).toEqual(["None", "Sunday Tennis"]);
    expect(options[1]).toHaveAttribute("aria-selected", "true");
  });

  it("is not called lost while the groups could not be read", async () => {
    readGroupsToAddTo.mockResolvedValueOnce({ kind: "failed" });
    renderForm({ groups: null, openedFrom: tuesdayHoops });
    await screen.findByRole("button", { name: "Try again" });

    expect(screen.queryByText(NO_LONGER)).toBeNull();
  });

  it("leaves the choice of who can see the game to nobody who is no longer its admin after a refusal", async () => {
    mockCreateGame.mockResolvedValueOnce({
      kind: "refused",
      error: { __typename: "RefusedError", reference: "reference-1" },
    });
    const startDate = new Date();
    const { rerender } = renderForm({ startDate, groups });
    await pickOption("Group", "Sunday Tennis");
    fireEvent.click(chosen("Everyone"));
    await choose("Select a sport", "Baseball");
    expect(await createdInput()).toMatchObject({ groupId: "group-2", visibility: "PUBLIC" });
    await waitFor(() => expect(toast.add).toHaveBeenCalledOnce());

    const noLongerAdmin = { ...sundayTennis, canUpdate: false };
    rerender(<CreateGameForm startDate={startDate} groups={[tuesdayHoops, noLongerAdmin]} />);
    expect(audience()).toBeNull();
    expect(screen.getByText("Who can see this: Only Sunday Tennis")).toBeInTheDocument();
    fireEvent.click(await screen.findByRole("button", { name: "Create Game" }));
    await waitFor(() => expect(mockCreateGame).toHaveBeenCalledTimes(2));
    const second = mockCreateGame.mock.calls[1][1];
    expect(second.groupId).toBe("group-2");
    expect(second.visibility).toBeUndefined();
  });
});

it("is drawn once and keeps the keyboard's place when the minute changes before the browser is ready", async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-03-10T19:21:59.900Z") });
  const page = (
    <WithMessages>
      <CreateGameForm startDate={new Date()} groups={[]} />
    </WithMessages>
  );
  const container = document.createElement("div");
  container.innerHTML = renderToString(page);
  document.body.append(container);
  expect(container).not.toHaveTextContent(/\d:\d\d/);
  const radio = screen.getByRole("radio", { name: "Everyone" });
  radio.focus();
  vi.setSystemTime(new Date("2026-03-10T19:22:00.100Z"));

  const onRecoverableError = vi.fn();
  const root = await act(async () => hydrateRoot(container, page, { onRecoverableError }));
  onTestFinished(() => {
    act(() => root.unmount());
    container.remove();
    vi.useRealTimers();
  });

  expect(onRecoverableError).not.toHaveBeenCalled();
  expect(radio).toHaveFocus();
  expect(screen.getByRole("button", { name: /Start Date/ })).toHaveTextContent(/:21 [AP]M$/);
});

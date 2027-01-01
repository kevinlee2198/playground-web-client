import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import {
  GameVisibility,
  PickleballScoringType,
  SportType,
  StatEntryMode,
} from "@/graphql/enums.generated";
import type { GameMetadataFragment } from "@/graphql/game.generated";
import type { GameMetadataInput } from "@/graphql/inputs.generated";
import { getRules } from "@/features/game/game-rules";
import messages from "../../../../messages/en.json";
import {
  belongsToGroup,
  belongsToNothing,
  belongsToSeason,
} from "../../../../tests/fixtures/mock-data/games";
import { sundayTennis, tuesdayHoops } from "../../../../tests/fixtures/mock-data/groups";
import {
  BOSTON_COMMON_LINE,
  bostonCommon,
  found,
  searchAnswers,
} from "../../../helpers/location-search";
import { pickOption } from "../../../helpers/pick-option";
import { renderWithMessages } from "../../../helpers/render-with-messages";
import { unknownSport } from "../../../helpers/unknown-sport";
import { withoutRules } from "../../../helpers/without-rules";

const { mockUpdateGame, readGroupsToAddTo } = vi.hoisted(() => ({
  mockUpdateGame: vi.fn(),
  readGroupsToAddTo: vi.fn(),
}));

vi.mock("@/features/game-page/reads/read-groups-to-add-to", () => ({ readGroupsToAddTo }));

vi.mock("@/features/game-page/actions", () => ({ updateGame: mockUpdateGame }));
vi.mock("@/components/auth/page-person", () => ({ usePageSubject: () => "alice" }));
vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn() } }));
vi.mock(
  "@/components/location/use-location-search",
  () => import("../../../helpers/location-search"),
);

import { UpdateGameForm } from "@/features/game-page/form/update-game-form";
import { toast } from "@/components/ui/toast";
import { useChange } from "@/hooks/use-change";

const worked = { kind: "worked", data: { __typename: "UpdateGameResponse" } };
const refusedInput = {
  kind: "refused",
  error: { __typename: "InputError", reference: "reference-1" },
};
const CHECK = "Check the date and time.";

const basketball: GameMetadataFragment = {
  __typename: "BasketballGameMetadata",
  basketballFormat: "FIVE_ON_FIVE",
  periods: 4,
};

const baseball: GameMetadataFragment = {
  __typename: "BaseballGameMetadata",
  innings: 9,
};

const football: GameMetadataFragment = {
  __typename: "FootballGameMetadata",
  footballFormat: "FLAG_FOOTBALL",
  periods: 4,
};

const tennis: GameMetadataFragment = {
  __typename: "TennisGameMetadata",
  tennisFormat: "SINGLES",
  tennisBestOf: 3,
  tiebreakFinalSet: true,
};

const volleyball: GameMetadataFragment = {
  __typename: "VolleyballGameMetadata",
  volleyballFormat: "INDOOR",
  volleyballBestOf: 3,
  pointsPerSet: 25,
  pointsPerFinalSet: 15,
  winByTwo: true,
};

const soccer: GameMetadataFragment = {
  __typename: "SoccerGameMetadata",
  soccerFormat: "SEVEN_ON_SEVEN",
  periods: 2,
  minutesPerPeriod: 25,
};

function pickleball(scoringType: string): GameMetadataFragment {
  return {
    __typename: "PickleballGameMetadata",
    pickleballFormat: "SINGLES",
    pickleballBestOf: 3,
    pointsPerGame: 11,
    winByTwo: true,
    scoringType: scoringType as PickleballScoringType,
  };
}

type FormProps = Omit<Parameters<typeof UpdateGameForm>[0], "change">;

function Form(props: FormProps) {
  return <UpdateGameForm change={useChange()} {...props} />;
}

function form(overrides: Partial<FormProps> = {}) {
  return (
    <Form
      gameId="1"
      isRecorded={false}
      home={belongsToNothing}
      canSetVisibility
      canChangeGroup={false}
      canLimitPlaces
      isStartFixed={false}
      currentLocalStart="2026-07-04T19:00"
      currentDescription={null}
      metadata={basketball}
      sportType={SportType.BASKETBALL}
      currentPlaces={null}
      inCount={0}
      currentPlace={null}
      currentCourt={null}
      currentVisibility={GameVisibility.PUBLIC}
      currentStatEntryMode={StatEntryMode.OPEN}
      {...overrides}
    />
  );
}

function renderForm(overrides?: Parameters<typeof form>[0]) {
  return renderWithMessages(form(overrides));
}

function changeNumber(label: RegExp, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function flip(name: string) {
  fireEvent.click(screen.getByRole("switch", { name }));
}

function changePeriods(value: string) {
  fireEvent.click(screen.getByRole("button", { name: "Game Rules" }));
  changeNumber(/periods/i, value);
}

function choose(name: string) {
  fireEvent.click(screen.getByRole("radio", { name }));
}

function press(name: string) {
  fireEvent.click(screen.getByRole("button", { name }));
}

async function savedInput(call = 1) {
  fireEvent.click(await screen.findByRole("button", { name: "Save" }));
  await waitFor(() => expect(mockUpdateGame).toHaveBeenCalledTimes(call));
  const [owner, input] = mockUpdateGame.mock.lastCall!;
  expect(owner).toBe("alice");
  return input;
}

async function changeStartTime() {
  fireEvent.click(screen.getByRole("button", { name: /Start Date/ }));
  fireEvent.change(await screen.findByLabelText("Start Time"), { target: { value: "05:30" } });
  return "2026-07-04T05:30";
}

beforeEach(() => {
  mockUpdateGame.mockReset().mockResolvedValue(worked);
  readGroupsToAddTo
    .mockReset()
    .mockResolvedValue({ kind: "loaded", data: [tuesdayHoops, sundayTennis] });
  vi.mocked(toast.add).mockReset();
});

const OPENED: Record<SportType, GameMetadataFragment> = {
  BASEBALL: baseball,
  BASKETBALL: basketball,
  FOOTBALL: football,
  TENNIS: tennis,
  PICKLEBALL: pickleball("SIDE_OUT"),
  VOLLEYBALL: volleyball,
  SOCCER: soccer,
};

describe("UpdateGameForm's game rules", () => {
  const CHANGES: Record<
    SportType,
    { change: () => void | Promise<void>; sent: GameMetadataInput }
  > = {
    BASEBALL: {
      change: () => changeNumber(/innings/i, "7"),
      sent: { baseball: { innings: 7 } },
    },
    BASKETBALL: {
      change: () => changeNumber(/periods/i, "2"),
      sent: { basketball: { periods: 2 } },
    },
    FOOTBALL: {
      change: () => changeNumber(/periods/i, "2"),
      sent: { football: { periods: 2 } },
    },
    TENNIS: {
      change: async () => {
        await pickOption("Best Of", "5");
        flip("Tiebreak in Final Set");
      },
      sent: { tennis: { bestOf: 5, tiebreakFinalSet: false } },
    },
    PICKLEBALL: {
      change: async () => {
        await pickOption("Best Of", "1");
        await pickOption("Points Per Game", "15");
        await pickOption("Scoring Type", "Rally scoring");
        flip("Win by Two");
      },
      sent: {
        pickleball: {
          bestOf: 1,
          pointsPerGame: 15,
          winByTwo: false,
          scoringType: "RALLY",
        },
      },
    },
    VOLLEYBALL: {
      change: async () => {
        await pickOption("Best Of", "5");
        changeNumber(/points per set/i, "21");
        changeNumber(/points per final set/i, "11");
        flip("Win by Two");
      },
      sent: {
        volleyball: {
          bestOf: 5,
          pointsPerSet: 21,
          pointsPerFinalSet: 11,
          winByTwo: false,
        },
      },
    },
    SOCCER: {
      change: () => {
        changeNumber(/number of periods/i, "3");
        changeNumber(/minutes per period/i, "20");
      },
      sent: { soccer: { periods: 3, minutesPerPeriod: 20 } },
    },
  };

  it.each(Object.values(SportType))("send every changed value of a %s game", async (sportType) => {
    const { change, sent } = CHANGES[sportType];
    renderForm({ sportType, metadata: OPENED[sportType] });
    fireEvent.click(screen.getByRole("button", { name: "Game Rules" }));
    await change();

    expect((await savedInput()).metadata).toEqual(sent);
  });
});

describe("UpdateGameForm's lists", () => {
  it.each<[string, SportType, GameMetadataFragment, string, object]>([
    ["Best Of", SportType.TENNIS, tennis, "3", { tennis: { bestOf: null } }],
    ["Best Of", SportType.PICKLEBALL, pickleball("RALLY"), "3", { pickleball: { bestOf: null } }],
    [
      "Points Per Game",
      SportType.PICKLEBALL,
      pickleball("RALLY"),
      "11",
      { pickleball: { pointsPerGame: null } },
    ],
    [
      "Scoring Type",
      SportType.PICKLEBALL,
      pickleball("RALLY"),
      "Rally scoring",
      { pickleball: { scoringType: null } },
    ],
    ["Best Of", SportType.VOLLEYBALL, volleyball, "3", { volleyball: { bestOf: null } }],
  ])(
    "%s of a %s game is sent as null when it was taken back, and not at all when it was chosen again",
    async (list, sportType, metadata, opened, expected) => {
      renderForm({ sportType, metadata });
      press("Game Rules");
      const field = screen.getByRole("combobox", { name: list });
      expect(field).toHaveTextContent(opened);
      await pickOption(list, "Not set");
      expect(field).toHaveTextContent("Not set");
      expect(await savedInput()).toEqual({ id: "1", metadata: expected });

      await screen.findByRole("button", { name: "Save" });
      await pickOption(list, opened);
      choose("Only the people in this game");
      expect(await savedInput(2)).toEqual({ id: "1", visibility: "PRIVATE" });
    },
  );
});

describe("UpdateGameForm's numbers", () => {
  function openWith(sportType: SportType, metadata: GameMetadataFragment) {
    renderForm({ sportType, metadata });
    press("Game Rules");
  }

  it.each(
    Object.values(SportType).flatMap((sportType) =>
      getRules(sportType)
        .filter(({ kind }) => kind === "number")
        .map(({ name }) => [sportType, name] as const),
    ),
  )("an emptied number of a %s game is sent as null: %s", async (sportType, rule) => {
    openWith(sportType, OPENED[sportType]);
    const number = screen.getByRole("spinbutton", { name: messages.game.form[rule] });
    expect(number).not.toHaveValue(null);
    fireEvent.change(number, { target: { value: "" } });

    expect(await savedInput()).toEqual({
      id: "1",
      metadata: { [sportType.toLowerCase()]: { [rule]: null } },
    });
  });

  it("a number that was already empty is not sent", async () => {
    openWith(SportType.VOLLEYBALL, {
      ...volleyball,
      pointsPerFinalSet: null,
    } as GameMetadataFragment);
    changeNumber(/points per set/i, "");
    changeNumber(/points per final set/i, "11");
    changeNumber(/points per final set/i, "");

    expect(await savedInput()).toEqual({
      id: "1",
      metadata: { volleyball: { pointsPerSet: null } },
    });
  });

  it("an emptied number that is typed back to its opened value is not sent", async () => {
    openWith(SportType.BASKETBALL, basketball);
    changeNumber(/periods/i, "");
    changeNumber(/periods/i, "4");
    choose("Only the people in this game");

    expect(await savedInput()).toEqual({ id: "1", visibility: "PRIVATE" });
  });
});

describe("UpdateGameForm for a sport the app does not know", () => {
  it("saves the other fields and leaves the metadata out", async () => {
    renderForm(unknownSport);
    fireEvent.click(screen.getByRole("radio", { name: "Only the people in this game" }));

    expect(await savedInput()).toEqual({
      id: "1",
      visibility: "PRIVATE",
    });
  });

  it("offers no game rules", () => {
    renderForm(unknownSport);

    expect(screen.queryByRole("button", { name: "Game Rules" })).toBeNull();
  });
});

describe("UpdateGameForm with a current value the app does not know", () => {
  it("selects no visibility, and saves another field without sending one", async () => {
    renderForm({ currentVisibility: "SECRET" as GameVisibility });
    for (const name of ["Everyone", "Everyone, joining by invitation", "Only the people in this game"]) {
      expect(screen.getByRole("radio", { name })).not.toBeChecked();
    }
    changePeriods("2");

    expect(await savedInput()).toEqual({ id: "1", metadata: { basketball: { periods: 2 } } });
  });

  it("sends a visibility the person picks instead", async () => {
    renderForm({ currentVisibility: "SECRET" as GameVisibility });
    fireEvent.click(screen.getByRole("radio", { name: "Everyone" }));

    expect(await savedInput()).toMatchObject({ visibility: "PUBLIC" });
  });

  it("saves another field without sending the stat entry mode", async () => {
    renderForm({ currentStatEntryMode: "REFEREES" as StatEntryMode });
    changePeriods("2");

    expect(await savedInput()).toEqual({ id: "1", metadata: { basketball: { periods: 2 } } });
  });

  it("shows no scoring type, and saves another field without sending one", async () => {
    renderForm({ sportType: SportType.PICKLEBALL, metadata: pickleball("GOLDEN") });
    fireEvent.click(screen.getByRole("button", { name: "Game Rules" }));
    expect(screen.queryByText("GOLDEN")).toBeNull();
    expect(screen.getByRole("combobox", { name: "Scoring Type" })).toHaveTextContent("Not set");
    fireEvent.click(screen.getByRole("switch", { name: /win by/i }));

    expect((await savedInput()).metadata).toEqual({ pickleball: { winByTwo: false } });
  });
});

describe("UpdateGameForm's start date", () => {
  it("opens with the clock time at the place", () => {
    renderForm();

    expect(
      screen.getByRole("button", { name: /July 4, 2026 at 7:00 PM/ }),
    ).toBeInTheDocument();
  });

  it("is sent when it changed", async () => {
    renderForm();
    const localStart = await changeStartTime();

    expect(await savedInput()).toEqual({ id: "1", localStart });
  });

  describe("before a move", () => {
    const ASKED_AGAIN =
      "Another day: everybody is asked again, and guests that players brought are taken off.";

    async function pickDay(day: RegExp) {
      fireEvent.click(screen.getByRole("button", { name: /Start Date/ }));
      fireEvent.click(await screen.findByRole("button", { name: day }));
    }

    it.each(["Asia/Tokyo", "America/Los_Angeles"])(
      "says that everybody is asked again only while the day at the place is another one, read in %s",
      async (timeZone) => {
        vi.stubEnv("TZ", timeZone);
        onTestFinished(() => void vi.unstubAllEnvs());
        renderForm({ currentLocalStart: "2026-07-04T23:00" });
        expect(screen.queryByText(ASKED_AGAIN)).toBeNull();

        await changeStartTime();
        expect(screen.queryByText(ASKED_AGAIN)).toBeNull();

        fireEvent.click(await screen.findByRole("button", { name: /July 5th, 2026/ }));
        expect(screen.getByText(ASKED_AGAIN)).toBeInTheDocument();

        fireEvent.click(screen.getByRole("button", { name: /July 4th, 2026/ }));
        expect(screen.queryByText(ASKED_AGAIN)).toBeNull();
      },
    );

    it("goes by the day the game has now, when somebody else moved it meanwhile", async () => {
      const { rerender } = renderForm();
      rerender(form({ currentLocalStart: "2026-07-05T19:00" }));
      expect(screen.queryByText(ASKED_AGAIN)).toBeNull();

      await changeStartTime();
      expect(screen.getByText(ASKED_AGAIN)).toBeInTheDocument();
    });

    it("does not stop the save", async () => {
      renderForm();
      await pickDay(/July 5th, 2026/);

      expect(await savedInput()).toEqual({ id: "1", localStart: "2026-07-05T19:00" });
    });
  });

  it("is not offered when it is fixed", async () => {
    renderForm({ isStartFixed: true });
    expect(screen.queryByRole("button", { name: /Start Date/ })).toBeNull();
    changePeriods("2");

    expect(await savedInput()).toEqual({ id: "1", metadata: { basketball: { periods: 2 } } });
  });
});

describe("UpdateGameForm's place and court", () => {
  const atPark = {
    currentPlace: {
      name: "City Park",
      address: { street: null, city: "Denver", state: null, postalCode: null, country: "USA" },
      coordinates: { latitude: 39.74, longitude: -104.95 },
    },
    currentCourt: "Court 3",
  };
  const where = () => screen.getByRole("combobox", { name: "Where?" });
  const court = () => screen.getByRole("textbox", { name: "Court or field" });

  function typePlace(text: string) {
    fireEvent.change(where(), { target: { value: text } });
  }

  it("open with what is stored, and are not sent when they did not change", async () => {
    renderForm(atPark);
    expect(where()).toHaveValue("City Park, Denver, USA");
    expect(court()).toHaveValue("Court 3");
    typePlace("City Park, Denver");
    typePlace("City Park, Denver, USA");
    choose("Only the people in this game");

    expect(await savedInput()).toEqual({ id: "1", visibility: "PRIVATE" });
  });

  it("are sent together when another place was picked, so that the court stays", async () => {
    renderForm(atPark);
    typePlace("Boston");
    fireEvent.mouseDown(screen.getByRole("option", { name: BOSTON_COMMON_LINE }));

    expect(await savedInput()).toEqual({
      id: "1",
      place: { own: bostonCommon },
      court: "Court 3",
    });
  });

  it("send the venue that was picked", async () => {
    searchAnswers({ answer: found([{ ...bostonCommon, venue: { id: "7" } }]) });
    onTestFinished(() => searchAnswers());
    renderForm(atPark);
    typePlace("Boston");
    fireEvent.mouseDown(screen.getByRole("option", { name: BOSTON_COMMON_LINE }));

    expect(await savedInput()).toEqual({ id: "1", place: { venueId: "7" }, court: "Court 3" });
  });

  it("say nothing about the address of a venue, which is public anyway", () => {
    renderForm({ currentPlace: { ...atPark.currentPlace, venue: { id: "7" } } });

    expect(where()).not.toHaveAccessibleDescription();
  });

  it("send the typed words when the text was changed after a pick", async () => {
    renderForm(atPark);
    typePlace("City Park, north side");

    expect(await savedInput()).toEqual({
      id: "1",
      place: { own: { name: "City Park, north side" } },
      court: "Court 3",
    });
  });

  it("send null for a place that was taken away, and offer no court without one", async () => {
    renderForm(atPark);
    press("Clear location");
    expect(screen.queryByLabelText("Court or field")).not.toBeInTheDocument();

    expect(await savedInput()).toEqual({ id: "1", place: null });
  });

  it.each([
    ["Court 4", "Court 4"],
    ["", null],
  ])("send only the court when it was changed to '%s'", async (typed, sent) => {
    renderForm(atPark);
    fireEvent.change(court(), { target: { value: typed } });

    expect(await savedInput()).toEqual({ id: "1", court: sent });
  });

  const WHO_SEES_IT = "Everyone who can see this game can see this address until the game is over.";
  const PICK = "Pick the park or an address so that people nearby can find this game.";

  it("say who can see the address, as soon as the game is not private", () => {
    renderForm({ ...atPark, currentVisibility: GameVisibility.PRIVATE });
    expect(where()).not.toHaveAccessibleDescription();

    for (const name of ["Everyone, joining by invitation", "Everyone"]) {
      choose(name);
      expect(where()).toHaveAccessibleDescription(WHO_SEES_IT);
    }
  });

  it("ask for a place on the map while there are only typed words, if people nearby can find the game", () => {
    renderForm();
    expect(where()).not.toHaveAccessibleDescription();
    typePlace("The usual spot");
    expect(where()).toHaveAccessibleDescription(PICK);

    for (const name of ["Anyone with the link", "Only the people in this game"]) {
      choose(name);
      expect(where()).not.toHaveAccessibleDescription();
    }
  });

  it("say nothing about the address or the map in a game recorded after it was played", () => {
    renderForm({ ...atPark, isRecorded: true, currentVisibility: GameVisibility.LINK });
    expect(where()).not.toHaveAccessibleDescription();
    typePlace("The usual spot");

    expect(where()).not.toHaveAccessibleDescription();
  });
});

describe("UpdateGameForm's choices of who can see the game", () => {
  const shown = () =>
    within(screen.getByRole("radiogroup", { name: "Who can see this" }))
      .getAllByRole("radio")
      .map((radio) => document.getElementById(radio.getAttribute("aria-labelledby")!)!.textContent);

  it.each([
    [
      "a game recorded after it was played",
      { isRecorded: true, currentVisibility: GameVisibility.LINK },
      ["Anyone with the link", "Only the people in this game"],
      "Anyone with the link",
    ],
    [
      "a group's planned game",
      { home: belongsToGroup, currentVisibility: GameVisibility.PRIVATE },
      ["Only Tuesday Hoops", "Anyone with the link", "Everyone"],
      "Only Tuesday Hoops",
    ],
  ])("are those of %s, and what it has is chosen", (_what, game, offered, chosen) => {
    renderForm(game);

    expect(shown()).toEqual(offered);
    expect(screen.getByRole("radio", { name: chosen })).toBeChecked();
  });

  it("send the link of a game recorded after it was played", async () => {
    renderForm({ isRecorded: true, currentVisibility: GameVisibility.PRIVATE });
    choose("Anyone with the link");

    expect(await savedInput()).toEqual({ id: "1", visibility: "LINK" });
  });

  it("say before a group's game gets a link that people outside can open it", () => {
    const line = "People outside the group will be able to open this game.";
    renderForm({ home: belongsToGroup, currentVisibility: GameVisibility.PRIVATE });
    expect(screen.queryByText(line)).toBeNull();

    choose("Anyone with the link");
    expect(screen.getByText(line)).toBeInTheDocument();
  });

  it.each([
    [8, "Everyone will see the place and the 8 who are in."],
    [1, "Everyone will see the place and the 1 who is in."],
    [0, "Everyone will see the place and who is in."],
  ])("say before a group's game with %d in is opened what everyone will see", (inCount, line) => {
    renderForm({
      home: belongsToGroup,
      currentVisibility: GameVisibility.PRIVATE,
      inCount,
    });
    expect(screen.queryByText(line)).toBeNull();

    choose("Everyone");
    expect(screen.getByText(line)).toBeInTheDocument();

    choose("Only Tuesday Hoops");
    expect(screen.queryByText(line)).toBeNull();
  });

  it.each([
    ["a group's game that everyone sees already", { home: belongsToGroup }],
    ["a game of no group", { currentVisibility: GameVisibility.PRIVATE }],
  ])("say nothing of the kind for %s", (_what, game) => {
    renderForm({ ...game, inCount: 8 });
    choose("Everyone");

    expect(screen.queryByText(/^Everyone will see/)).toBeNull();
  });

  it("are not there for somebody who may not set it, only a line that says who can see the game", async () => {
    renderForm({
      home: belongsToGroup,
      canSetVisibility: false,
      currentVisibility: GameVisibility.PRIVATE,
    });

    expect(screen.queryByRole("radiogroup", { name: "Who can see this" })).toBeNull();
    expect(screen.getByText("Who can see this: Only Tuesday Hoops")).toBeInTheDocument();
    const localStart = await changeStartTime();
    expect(await savedInput()).toEqual({ id: "1", localStart });
  });

  it("send nothing once the person may no longer set it, also after they chose", async () => {
    const { rerender } = renderForm();
    choose("Only the people in this game");
    const localStart = await changeStartTime();
    rerender(form({ canSetVisibility: false }));

    expect(await savedInput()).toEqual({ id: "1", localStart });
  });
});

describe("UpdateGameForm's group", () => {
  const NO_LONGER = "You can no longer add games to this group.";
  const group = () => screen.queryByRole("combobox", { name: "Group" });
  const takeOut = () => screen.queryByRole("switch", { name: "Take out of the group" });
  const audience = () => screen.queryByRole("radiogroup", { name: "Who can see this" });
  const ofGroup = {
    canChangeGroup: true,
    home: belongsToGroup,
    currentVisibility: GameVisibility.PRIVATE,
  };

  it.each([
    ["a game of no group", belongsToNothing],
    ["a group's game", belongsToGroup],
    ["a league's game", belongsToSeason],
  ])("is not offered for %s to somebody who may not change it, and no groups are read", (_what, home) => {
    renderForm({ home });

    expect(group()).toBeNull();
    expect(takeOut()).toBeNull();
    expect(readGroupsToAddTo).not.toHaveBeenCalled();
  });

  it("is not there for somebody without a group to add a game to", async () => {
    readGroupsToAddTo.mockResolvedValue({ kind: "loaded", data: [] });
    renderForm({ canChangeGroup: true });

    await waitFor(() => expect(screen.queryByText("Loading…")).toBeNull());
    expect(screen.queryByText("Group")).toBeNull();
  });

  it("can be read again when it could not be read, and what was entered stays", async () => {
    readGroupsToAddTo.mockResolvedValueOnce({ kind: "failed" });
    renderForm({ canChangeGroup: true });
    choose("Anyone with the link");
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));

    await waitFor(() => expect(group()).toHaveTextContent("None"));
    expect(screen.getByRole("radio", { name: "Anyone with the link" })).toBeChecked();
  });

  it.each([
    [GameVisibility.PUBLIC, "Everyone", undefined],
    [GameVisibility.PROTECTED, "Only Tuesday Hoops", "PRIVATE"],
    [GameVisibility.LINK, "Anyone with the link", undefined],
    [GameVisibility.PRIVATE, "Only Tuesday Hoops", undefined],
  ])("takes a %s game in, and says before saving who will see it", async (before, after, sent) => {
    renderForm({ canChangeGroup: true, currentVisibility: before });
    await screen.findByRole("combobox", { name: "Group" });
    await pickOption("Group", "Tuesday Hoops");

    expect(screen.getByText("Everyone in Tuesday Hoops will see this game.")).toBeInTheDocument();
    expect(audience()).toBeNull();
    expect(screen.getByText(`Who can see this: ${after}`)).toBeInTheDocument();
    expect(await savedInput()).toEqual({ id: "1", groupId: "group-1", visibility: sent });
  });

  it("leaves its admin the choices of a group's game", async () => {
    renderForm({ canChangeGroup: true, currentVisibility: GameVisibility.PRIVATE });
    await screen.findByRole("combobox", { name: "Group" });
    await pickOption("Group", "Sunday Tennis");
    expect(within(audience()!).getAllByRole("radio")).toHaveLength(3);
    expect(screen.getByRole("radio", { name: "Only Sunday Tennis" })).toBeChecked();
    choose("Anyone with the link");

    expect(await savedInput()).toEqual({ id: "1", groupId: "group-2", visibility: "LINK" });
  });

  it("taken back changes nothing", async () => {
    const onSuccess = vi.fn();
    renderForm({ canChangeGroup: true, currentVisibility: GameVisibility.PROTECTED, onSuccess });
    await screen.findByRole("combobox", { name: "Group" });
    await pickOption("Group", "Tuesday Hoops");
    await pickOption("Group", "None");
    expect(screen.getByRole("radio", { name: "Everyone, joining by invitation" })).toBeChecked();
    press("Save");

    await waitFor(() => expect(onSuccess).toHaveBeenCalledOnce());
    expect(mockUpdateGame).not.toHaveBeenCalled();
  });

  it("says nothing about more games of the group a game is in, when the person can add none to it", async () => {
    readGroupsToAddTo.mockResolvedValue({ kind: "loaded", data: [sundayTennis] });
    renderForm(ofGroup);
    choose("Anyone with the link");
    await savedInput();

    expect(screen.queryByText(NO_LONGER)).toBeNull();
  });

  it("reads the groups again after a refusal, keeps the chosen one and says that it takes no more games", async () => {
    mockUpdateGame.mockResolvedValueOnce({
      kind: "refused",
      error: { __typename: "RefusedError", reference: "reference-1" },
    });
    renderForm({ canChangeGroup: true });
    await screen.findByRole("combobox", { name: "Group" });
    await pickOption("Group", "Tuesday Hoops");
    readGroupsToAddTo.mockResolvedValue({ kind: "loaded", data: [sundayTennis] });
    const first = await savedInput();

    expect(await screen.findByText(NO_LONGER)).toBeInTheDocument();
    expect(screen.queryByText("Everyone in Tuesday Hoops will see this game.")).toBeNull();
    expect(group()).toHaveTextContent("Tuesday Hoops");
    expect(await savedInput(2)).toEqual(first);
  });

  it("is left with one switch that says who can see the game then, and sends null", async () => {
    renderForm(ofGroup);
    expect(group()).toBeNull();
    fireEvent.click(takeOut()!);

    expect(audience()).toBeNull();
    expect(
      screen.getByText("Who can see this: Only the people in this game"),
    ).toBeInTheDocument();
    expect(await savedInput()).toEqual({ id: "1", groupId: null });
    expect(readGroupsToAddTo).not.toHaveBeenCalled();
  });

  it("still says before saving that people outside can open the game when it is left as well", async () => {
    renderForm(ofGroup);
    choose("Anyone with the link");
    fireEvent.click(takeOut()!);

    expect(screen.getByText("Who can see this: Anyone with the link")).toBeInTheDocument();
    expect(
      screen.getByText("People outside the group will be able to open this game."),
    ).toBeInTheDocument();
    expect(await savedInput()).toEqual({ id: "1", groupId: null, visibility: "LINK" });
  });

  it("is not left when the switch was turned back", async () => {
    renderForm(ofGroup);
    fireEvent.click(takeOut()!);
    fireEvent.click(takeOut()!);
    choose("Anyone with the link");

    expect(await savedInput()).toEqual({ id: "1", visibility: "LINK" });
  });

  it("is not changed once somebody else has changed it", async () => {
    const { rerender } = renderForm({ canChangeGroup: true });
    await screen.findByRole("combobox", { name: "Group" });
    await pickOption("Group", "Tuesday Hoops");
    const localStart = await changeStartTime();
    rerender(form({ canSetVisibility: false, home: belongsToGroup }));

    expect(await savedInput()).toEqual({ id: "1", localStart });
  });
});

describe("UpdateGameForm's note", () => {
  const played = { isRecorded: true, isStartFixed: true, currentVisibility: GameVisibility.LINK };

  function write(note: string) {
    fireEvent.change(screen.getByLabelText("Note"), { target: { value: note } });
  }

  it.each([
    ["the changed words", " Rain in the third. ", "Rain in the third."],
    ["null when it was emptied", " ", null],
  ])("sends only %s", async (_what, typed, sent) => {
    renderForm({ ...played, currentDescription: "Sun all day." });
    expect(screen.getByLabelText("Note")).toHaveValue("Sun all day.");
    write(typed);

    expect(await savedInput()).toEqual({ id: "1", description: sent });
  });

  it("is not sent when it did not change", async () => {
    renderForm({ ...played, currentDescription: "Sun all day." });
    choose("Only the people in this game");

    expect(await savedInput()).toEqual({ id: "1", visibility: "PRIVATE" });
  });

  it("stops the save when it is too long", async () => {
    renderForm(played);
    write("x".repeat(1001));
    press("Save");

    expect(await screen.findByRole("alert")).toHaveTextContent("Must be 1,000 characters or less");
    expect(screen.getByLabelText("Note")).toHaveFocus();
    expect(mockUpdateGame).not.toHaveBeenCalled();
  });

  it("is not there for a planned game", () => {
    renderForm();
    expect(screen.queryByLabelText("Note")).not.toBeInTheDocument();
  });
});

describe("UpdateGameForm's choice of who enters stats", () => {
  const choice = () => screen.queryByRole("radiogroup", { name: "Who can enter stats?" });

  it.each([
    ["belongs to nothing", belongsToNothing],
    ["belongs to a group", belongsToGroup],
  ])("is there for a game that %s", async (_what, home) => {
    renderForm({ home });
    expect(choice()).toBeInTheDocument();
    choose("Manager only");

    expect(await savedInput()).toEqual({ id: "1", statEntryMode: "MANAGER_ONLY" });
  });

  it("is not there for a game recorded after it was played, where it is fixed", () => {
    renderForm({ isRecorded: true, currentStatEntryMode: StatEntryMode.SELF_REPORT });

    expect(choice()).toBeNull();
  });

  it("is not there for a season's game, and nothing is sent about it", async () => {
    renderForm({ home: belongsToSeason });
    expect(choice()).toBeNull();
    choose("Only City League");

    expect(await savedInput()).toEqual({ id: "1", visibility: "PRIVATE" });
  });
});

describe("UpdateGameForm", () => {
  it.each(Object.values(SportType))("shows what nobody chose for a %s game as not set, and sends only what was changed", async (sportType) => {
    renderForm({ sportType, metadata: withoutRules(OPENED[sportType]) });
    press("Game Rules");
    const lists = screen.queryAllByRole("combobox").filter(({ id }) => id !== "place");
    for (const list of lists) expect(list).toHaveTextContent("Not set");
    for (const number of screen.queryAllByRole("spinbutton")) expect(number).toHaveValue(null);
    choose("Only the people in this game");

    expect(await savedInput()).toEqual({ id: "1", visibility: "PRIVATE" });
  });

  it("does not send back a change by someone else", async () => {
    const { rerender } = renderForm();
    rerender(
      form({
        currentLocalStart: "2026-08-01T10:00",
        currentStatEntryMode: StatEntryMode.MANAGER_ONLY,
        metadata: { ...basketball, periods: 2 } as GameMetadataFragment,
      }),
    );
    choose("Only the people in this game");

    expect(await savedInput()).toEqual({ id: "1", visibility: "PRIVATE" });
  });

  it("closes without a request when nothing differs", async () => {
    const onSuccess = vi.fn();
    renderForm({ onSuccess });
    choose("Only the people in this game");
    choose("Everyone");
    fireEvent.change(screen.getByRole("combobox", { name: "Where?" }), { target: { value: "Gym" } });
    press("Clear location");
    fireEvent.click(screen.getByRole("button", { name: /Start Date/ }));
    const time = await screen.findByLabelText("Start Time");
    const opened = (time as HTMLInputElement).value;
    fireEvent.change(time, { target: { value: "05:30" } });
    fireEvent.change(time, { target: { value: opened } });
    fireEvent.click(await screen.findByRole("button", { name: "Save" }));

    await waitFor(() => expect(onSuccess).toHaveBeenCalledOnce());
    expect(mockUpdateGame).not.toHaveBeenCalled();
  });

  it("closes without a message when the change worked", async () => {
    const onSuccess = vi.fn();
    renderForm({ onSuccess });
    choose("Only the people in this game");
    await savedInput();

    await waitFor(() => expect(onSuccess).toHaveBeenCalledOnce());
    expect(toast.add).not.toHaveBeenCalled();
  });

  it("keeps the entries after a failure", async () => {
    mockUpdateGame.mockResolvedValueOnce({ kind: "failed" });
    const onSuccess = vi.fn();
    renderForm({ onSuccess });
    choose("Only the people in this game");
    changePeriods("2");
    const first = await savedInput();

    await waitFor(() =>
      expect(toast.add).toHaveBeenCalledExactlyOnceWith({
        title: "Something went wrong. Try again.",
        type: "error",
      }),
    );
    expect(onSuccess).not.toHaveBeenCalled();
    expect(screen.getByRole("radio", { name: "Only the people in this game" })).toBeChecked();
    expect(screen.getByLabelText(/periods/i)).toHaveValue(2);
    expect(await savedInput(2)).toEqual(first);
  });

  it("shows the sentence for a refused date, keeps the entries, and drops the sentence with the next send", async () => {
    mockUpdateGame.mockResolvedValueOnce(refusedInput);
    const onSuccess = vi.fn();
    renderForm({ onSuccess });
    const localStart = await changeStartTime();
    await savedInput();

    expect(await screen.findByRole("alert")).toHaveTextContent(CHECK);
    expect(toast.add).not.toHaveBeenCalled();
    expect(onSuccess).not.toHaveBeenCalled();

    expect(await savedInput(2)).toEqual({ id: "1", localStart });
    await waitFor(() => expect(onSuccess).toHaveBeenCalledOnce());
    expect(screen.queryByText(CHECK)).toBeNull();
  });
});

it("keeps Save focusable while it sends", async () => {
  mockUpdateGame.mockReturnValue(new Promise(() => {}));
  renderForm();
  choose("Only the people in this game");
  press("Save");

  const saving = await screen.findByRole("button", { name: "Saving…" });
  expect(saving).toHaveAttribute("aria-disabled", "true");
  expect(saving).not.toHaveAttribute("disabled");
});

describe("UpdateGameForm with something wrong", () => {
  it.each(["0", "2.5", "100"])("opens the folded options at %s, and keeps the entries", async (typed) => {
    renderForm();
    choose("Only the people in this game");
    changePeriods(typed);
    press("Game Rules");
    press("Save");

    expect(await screen.findByRole("alert")).toHaveTextContent("Enter a whole number from 1 to 99.");
    const field = screen.getByRole("spinbutton", { name: "Number of Periods" });
    expect(field).toHaveFocus();
    expect(field).toHaveValue(Number(typed));
    expect(mockUpdateGame).not.toHaveBeenCalled();

    changeNumber(/periods/i, "2");
    expect(await savedInput()).toEqual({
      id: "1",
      visibility: "PRIVATE",
      metadata: { basketball: { periods: 2 } },
    });
  });

  it("says it itself where the browser would only show its own bubble", async () => {
    renderForm();
    changePeriods("0");
    screen.getByLabelText<HTMLInputElement>(/periods/i).setCustomValidity("wrong");
    press("Save");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Enter a whole number from 1 to 99.",
    );
  });

  it("is not stopped by a stored number above the limit", async () => {
    renderForm({ metadata: { ...basketball, periods: 120 } as GameMetadataFragment });
    choose("Only the people in this game");

    expect(await savedInput()).toEqual({ id: "1", visibility: "PRIVATE" });
  });

  it("is not stopped by a stored choice that its list does not offer", async () => {
    renderForm({
      sportType: SportType.PICKLEBALL,
      metadata: { ...pickleball("RALLY"), pickleballBestOf: 7, pointsPerGame: 9 } as GameMetadataFragment,
    });
    choose("Only the people in this game");

    expect(await savedInput()).toEqual({ id: "1", visibility: "PRIVATE" });
  });
});

describe("UpdateGameForm's places", () => {
  it.each([
    ["a new number", 10, "12", 12],
    ["no limit", 10, "", null],
    ["a first limit", null, "8", 8],
  ])("sends %s", async (_what, currentPlaces, typed, places) => {
    renderForm({ currentPlaces });
    changeNumber(/Places/, typed);
    expect(await savedInput()).toEqual({ id: "1", places });
  });

  it("does not send a number that is not whole", async () => {
    renderForm({ currentPlaces: 10 });
    changeNumber(/Places/, "0");
    press("Save");
    expect(await screen.findByRole("alert")).toHaveTextContent("Enter a whole number, 1 or more.");
    expect(mockUpdateGame).not.toHaveBeenCalled();
  });

  it("does not ask when the places cannot be limited", () => {
    renderForm({ canLimitPlaces: false });
    expect(screen.queryByLabelText("Places")).toBeNull();
  });
});

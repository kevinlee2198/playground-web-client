import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  GameVisibility,
  PickleballScoringType,
  SportType,
  StatEntryMode,
} from "@/graphql/enums.generated";
import type { GameMetadataFragment } from "@/graphql/game.generated";
import type { GameMetadataInput } from "@/graphql/inputs.generated";
import { pickOption } from "../../helpers/pick-option";
import { renderWithMessages } from "../../helpers/render-with-messages";
import { unknownSport } from "../../helpers/unknown-sport";

const { mockUpdateGame } = vi.hoisted(() => ({ mockUpdateGame: vi.fn() }));

const boston = {
  address: { city: "Boston", country: "USA" },
  coordinates: { latitude: 42.36, longitude: -71.06 },
};

vi.mock("@/app/[locale]/game/actions", () => ({ updateGame: mockUpdateGame }));
vi.mock("@/components/auth/page-person", () => ({ usePageSubject: () => "alice" }));
vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn() } }));
vi.mock("@/components/location/location-autocomplete", () => ({
  LocationAutocomplete: ({
    onSelect,
    onClear,
  }: {
    onSelect: (value: unknown) => void;
    onClear: () => void;
  }) => (
    <>
      <button type="button" onClick={() => onSelect({ ...boston, displayName: "Boston, USA" })}>
        Pick Boston
      </button>
      <button type="button" onClick={onClear}>
        Clear location
      </button>
    </>
  ),
}));

import { UpdateGameForm } from "@/components/game/update-game-form";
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
      isStartEditable
      currentLocalStart="2026-07-04T19:00"
      metadata={basketball}
      sportType={SportType.BASKETBALL}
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
  vi.mocked(toast.add).mockReset();
});

describe("UpdateGameForm's game rules", () => {
  const CHANGES: Record<
    SportType,
    { metadata: GameMetadataFragment; change: () => void | Promise<void>; sent: GameMetadataInput }
  > = {
    BASEBALL: {
      metadata: baseball,
      change: () => changeNumber(/innings/i, "7"),
      sent: { baseball: { innings: 7 } },
    },
    BASKETBALL: {
      metadata: basketball,
      change: () => changeNumber(/periods/i, "2"),
      sent: { basketball: { periods: 2 } },
    },
    FOOTBALL: {
      metadata: football,
      change: () => changeNumber(/periods/i, "2"),
      sent: { football: { periods: 2 } },
    },
    TENNIS: {
      metadata: tennis,
      change: async () => {
        await pickOption("Best Of", "5");
        flip("Tiebreak in Final Set");
      },
      sent: { tennis: { bestOf: 5, tiebreakFinalSet: false } },
    },
    PICKLEBALL: {
      metadata: pickleball("SIDE_OUT"),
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
      metadata: volleyball,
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
  };

  it.each(Object.values(SportType))("send every changed value of a %s game", async (sportType) => {
    const { metadata, change, sent } = CHANGES[sportType];
    renderForm({ sportType, metadata });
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
      choose("Private");
      expect(await savedInput(2)).toEqual({ id: "1", visibility: "PRIVATE" });
    },
  );
});

describe("UpdateGameForm's numbers", () => {
  function openWith(sportType: SportType, metadata: GameMetadataFragment) {
    renderForm({ sportType, metadata });
    press("Game Rules");
  }

  it.each<[string, SportType, GameMetadataFragment, RegExp, object]>([
    ["innings", SportType.BASEBALL, baseball, /innings/i, { baseball: { innings: null } }],
    ["periods", SportType.BASKETBALL, basketball, /periods/i, { basketball: { periods: null } }],
    [
      "points per set",
      SportType.VOLLEYBALL,
      volleyball,
      /points per set/i,
      { volleyball: { pointsPerSet: null } },
    ],
    [
      "points per final set",
      SportType.VOLLEYBALL,
      volleyball,
      /points per final set/i,
      { volleyball: { pointsPerFinalSet: null } },
    ],
  ])("an emptied number is sent as null: %s", async (_name, sportType, metadata, label, expected) => {
    openWith(sportType, metadata);
    changeNumber(label, "");

    expect(await savedInput()).toEqual({ id: "1", metadata: expected });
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
    choose("Private");

    expect(await savedInput()).toEqual({ id: "1", visibility: "PRIVATE" });
  });
});

describe("UpdateGameForm for a sport the app does not know", () => {
  it("saves the other fields and leaves the metadata out", async () => {
    renderForm(unknownSport);
    fireEvent.click(screen.getByRole("radio", { name: "Private" }));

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
    for (const name of ["Public", "Protected", "Private"]) {
      expect(screen.getByRole("radio", { name })).not.toBeChecked();
    }
    changePeriods("2");

    expect(await savedInput()).toEqual({ id: "1", metadata: { basketball: { periods: 2 } } });
  });

  it("sends a visibility the person picks instead", async () => {
    renderForm({ currentVisibility: "SECRET" as GameVisibility });
    fireEvent.click(screen.getByRole("radio", { name: "Public" }));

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

  it("is not offered for a game recorded after it was played", async () => {
    renderForm({ isStartEditable: false });
    expect(screen.queryByRole("button", { name: /Start Date/ })).toBeNull();
    changePeriods("2");

    expect(await savedInput()).toEqual({ id: "1", metadata: { basketball: { periods: 2 } } });
  });
});

describe("UpdateGameForm's location", () => {
  const currentLocation = {
    id: "location-1",
    name: null,
    address: { street: null, city: "Denver", state: null, postalCode: null, country: "USA" },
    coordinates: null,
  };

  it("is sent when another place was picked, without its label", async () => {
    renderForm({ currentLocation });
    press("Pick Boston");

    expect(await savedInput()).toEqual({ id: "1", location: boston });
  });

  it("is sent as null when it was cleared", async () => {
    renderForm({ currentLocation });
    press("Clear location");

    expect(await savedInput()).toEqual({ id: "1", location: null });
  });
});

describe("UpdateGameForm", () => {
  it.each<[SportType, GameMetadataFragment]>([
    [SportType.BASEBALL, { __typename: "BaseballGameMetadata", innings: null }],
    [SportType.BASKETBALL, { ...basketball, periods: null } as GameMetadataFragment],
    [SportType.FOOTBALL, { ...football, periods: null } as GameMetadataFragment],
    [
      SportType.TENNIS,
      { ...tennis, tennisBestOf: null, tiebreakFinalSet: null } as GameMetadataFragment,
    ],
    [
      SportType.PICKLEBALL,
      {
        __typename: "PickleballGameMetadata",
        pickleballFormat: "SINGLES",
        pickleballBestOf: null,
        pointsPerGame: null,
        winByTwo: null,
        scoringType: null,
      },
    ],
    [
      SportType.VOLLEYBALL,
      {
        __typename: "VolleyballGameMetadata",
        volleyballFormat: "INDOOR",
        volleyballBestOf: null,
        pointsPerSet: null,
        pointsPerFinalSet: null,
        winByTwo: null,
      },
    ],
  ])("shows what nobody chose for a %s game as not set, and sends only what was changed", async (sportType, metadata) => {
    renderForm({ sportType, metadata });
    press("Game Rules");
    for (const list of screen.queryAllByRole("combobox")) expect(list).toHaveTextContent("Not set");
    for (const number of screen.queryAllByRole("spinbutton")) expect(number).toHaveValue(null);
    choose("Private");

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
    choose("Private");

    expect(await savedInput()).toEqual({ id: "1", visibility: "PRIVATE" });
  });

  it("closes without a request when nothing differs", async () => {
    const onSuccess = vi.fn();
    renderForm({ onSuccess });
    choose("Private");
    choose("Public");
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
    choose("Private");
    await savedInput();

    await waitFor(() => expect(onSuccess).toHaveBeenCalledOnce());
    expect(toast.add).not.toHaveBeenCalled();
  });

  it("keeps the entries after a failure", async () => {
    mockUpdateGame.mockResolvedValueOnce({ kind: "failed" });
    const onSuccess = vi.fn();
    renderForm({ onSuccess });
    choose("Private");
    changePeriods("2");
    const first = await savedInput();

    await waitFor(() =>
      expect(toast.add).toHaveBeenCalledExactlyOnceWith({
        title: "Something went wrong. Try again.",
        type: "error",
      }),
    );
    expect(onSuccess).not.toHaveBeenCalled();
    expect(screen.getByRole("radio", { name: "Private" })).toBeChecked();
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

describe("UpdateGameForm with something wrong", () => {
  it.each(["0", "2.5", "100"])("opens the folded options at %s, and keeps the entries", async (typed) => {
    renderForm();
    choose("Private");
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
    choose("Private");

    expect(await savedInput()).toEqual({ id: "1", visibility: "PRIVATE" });
  });

  it("is not stopped by a stored choice that its list does not offer", async () => {
    renderForm({
      sportType: SportType.PICKLEBALL,
      metadata: { ...pickleball("RALLY"), pickleballBestOf: 7, pointsPerGame: 9 } as GameMetadataFragment,
    });
    choose("Private");

    expect(await savedInput()).toEqual({ id: "1", visibility: "PRIVATE" });
  });
});

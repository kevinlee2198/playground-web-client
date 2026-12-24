import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  GameVisibility,
  PickleballScoringType,
  SportType,
  StatEntryMode,
} from "@/graphql/enums.generated";
import type { GameMetadataFragment } from "@/graphql/game.generated";
import { pickOption } from "../../helpers/pick-option";
import { renderWithMessages } from "../../helpers/render-with-messages";
import { unknownSport } from "../../helpers/unknown-sport";

const { mockUpdateGame } = vi.hoisted(() => ({ mockUpdateGame: vi.fn() }));

vi.mock("@/app/[locale]/game/actions", () => ({ updateGame: mockUpdateGame }));
vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn() } }));
vi.mock("@/components/location/location-autocomplete", () => ({
  LocationAutocomplete: () => null,
}));

import { UpdateGameForm } from "@/components/game/update-game-form";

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

function renderForm(overrides: Partial<Parameters<typeof UpdateGameForm>[0]> = {}) {
  return renderWithMessages(
    <UpdateGameForm
      gameId="1"
      isStartEditable
      currentStartDate="2026-03-10T19:00:00.000Z"
      metadata={basketball}
      sportType={SportType.BASKETBALL}
      currentVisibility={GameVisibility.PUBLIC}
      currentStatEntryMode={StatEntryMode.OPEN}
      {...overrides}
    />,
  );
}

function changeNumber(label: RegExp, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function flip(name: string) {
  fireEvent.click(screen.getByRole("switch", { name }));
}

function changePeriods(value: string) {
  fireEvent.click(screen.getByRole("button", { name: "Advanced Options" }));
  changeNumber(/periods/i, value);
}

async function savedInput() {
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(mockUpdateGame).toHaveBeenCalledTimes(1));
  return mockUpdateGame.mock.calls[0][0];
}

beforeEach(() => {
  mockUpdateGame.mockReset().mockResolvedValue({ success: true, gameId: "1" });
});

describe("UpdateGameForm's advanced options", () => {
  it.each<[SportType, GameMetadataFragment, () => void | Promise<void>, object]>([
    [
      SportType.BASEBALL,
      baseball,
      () => changeNumber(/innings/i, "7"),
      { baseball: { innings: 7 } },
    ],
    [
      SportType.BASKETBALL,
      basketball,
      () => changeNumber(/periods/i, "2"),
      { basketball: { periods: 2 } },
    ],
    [
      SportType.FOOTBALL,
      football,
      () => changeNumber(/periods/i, "2"),
      { football: { periods: 2 } },
    ],
    [
      SportType.TENNIS,
      tennis,
      async () => {
        await pickOption("Best Of", "5");
        flip("Tiebreak in Final Set");
      },
      { tennis: { bestOf: 5, tiebreakFinalSet: false } },
    ],
    [
      SportType.PICKLEBALL,
      pickleball("SIDE_OUT"),
      async () => {
        await pickOption("Best Of", "1");
        await pickOption("Points Per Game", "15");
        await pickOption("Scoring Type", "Rally Scoring");
        flip("Win by Two");
      },
      {
        pickleball: {
          bestOf: 1,
          pointsPerGame: 15,
          winByTwo: false,
          scoringType: "RALLY",
        },
      },
    ],
    [
      SportType.VOLLEYBALL,
      volleyball,
      async () => {
        await pickOption("Best Of", "5");
        changeNumber(/points per set/i, "21");
        changeNumber(/points per final set/i, "11");
        flip("Win by Two");
      },
      {
        volleyball: {
          bestOf: 5,
          pointsPerSet: 21,
          pointsPerFinalSet: 11,
          winByTwo: false,
        },
      },
    ],
  ])("send every changed value of a %s game", async (sportType, metadata, change, expected) => {
    renderForm({ sportType, metadata });
    fireEvent.click(screen.getByRole("button", { name: "Advanced Options" }));
    await change();

    expect((await savedInput()).metadata).toEqual(expected);
  });

  it.each<[SportType, GameMetadataFragment, () => void, object]>([
    [
      SportType.TENNIS,
      tennis,
      () => flip("Tiebreak in Final Set"),
      { tennis: { tiebreakFinalSet: false } },
    ],
    [
      SportType.VOLLEYBALL,
      volleyball,
      () => changeNumber(/points per set/i, "21"),
      { volleyball: { pointsPerSet: 21 } },
    ],
  ])("send only the changed value of a %s game", async (sportType, metadata, change, expected) => {
    renderForm({ sportType, metadata });
    fireEvent.click(screen.getByRole("button", { name: "Advanced Options" }));
    change();

    expect((await savedInput()).metadata).toEqual(expected);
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

  it("offers no advanced options", () => {
    renderForm(unknownSport);

    expect(screen.queryByRole("button", { name: "Advanced Options" })).toBeNull();
  });
});

describe("UpdateGameForm with a current value the app does not know", () => {
  it("selects no visibility, and saves another field without sending one", async () => {
    renderForm({ currentVisibility: "SECRET" as GameVisibility });
    for (const name of ["Public", "Protected", "Private"]) {
      expect(screen.getByRole("radio", { name })).not.toBeChecked();
    }
    changePeriods("2");

    const input = await savedInput();
    expect(input.metadata).toEqual({ basketball: { periods: 2 } });
    expect(input).not.toHaveProperty("visibility");
  });

  it("sends a visibility the person picks instead", async () => {
    renderForm({ currentVisibility: "SECRET" as GameVisibility });
    fireEvent.click(screen.getByRole("radio", { name: "Public" }));

    expect(await savedInput()).toMatchObject({ visibility: "PUBLIC" });
  });

  it("saves another field without sending the stat entry mode", async () => {
    renderForm({ currentStatEntryMode: "REFEREES" as StatEntryMode });
    changePeriods("2");

    const input = await savedInput();
    expect(input.metadata).toEqual({ basketball: { periods: 2 } });
    expect(input).not.toHaveProperty("statEntryMode");
  });

  it("shows no scoring type, and saves another field without sending one", async () => {
    renderForm({ sportType: SportType.PICKLEBALL, metadata: pickleball("GOLDEN") });
    fireEvent.click(screen.getByRole("button", { name: "Advanced Options" }));
    expect(screen.queryByText("GOLDEN")).toBeNull();
    expect(screen.getByText("Select scoring type")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("switch", { name: /win by/i }));

    expect((await savedInput()).metadata).toEqual({ pickleball: { winByTwo: false } });
  });
});

describe("UpdateGameForm's start date", () => {
  it("is sent when it changed", async () => {
    renderForm();
    fireEvent.click(screen.getByRole("button", { name: /Start Date/ }));
    fireEvent.change(await screen.findByLabelText("Start Time"), { target: { value: "05:30" } });

    const { startDate } = await savedInput();

    const changed = new Date("2026-03-10T19:00:00.000Z");
    changed.setHours(5, 30);
    expect(startDate).toBe(changed.toISOString());
  });

  it("is not sent when it did not change", async () => {
    renderForm();
    changePeriods("2");

    expect(await savedInput()).not.toHaveProperty("startDate");
  });

  it("is not offered for a game recorded after it was played", async () => {
    renderForm({ isStartEditable: false });
    expect(screen.queryByRole("button", { name: /Start Date/ })).toBeNull();
    changePeriods("2");

    expect(await savedInput()).not.toHaveProperty("startDate");
  });
});

import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  GameVisibility,
  PickleballScoringType,
  SportType,
  StatEntryMode,
} from "@/graphql/enums.generated";
import type { GameMetadataFragment } from "@/graphql/game.generated";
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
      currentStartDate="2026-03-10T19:00:00.000Z"
      metadata={basketball}
      sportType={SportType.BASKETBALL}
      currentVisibility={GameVisibility.PUBLIC}
      currentStatEntryMode={StatEntryMode.OPEN}
      {...overrides}
    />,
  );
}

function changePeriods(value: string) {
  fireEvent.click(screen.getByRole("button", { name: "Advanced Options" }));
  fireEvent.change(screen.getByLabelText(/periods/i), { target: { value } });
}

async function savedInput() {
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(mockUpdateGame).toHaveBeenCalledTimes(1));
  return mockUpdateGame.mock.calls[0][0];
}

beforeEach(() => {
  mockUpdateGame.mockReset().mockResolvedValue({ success: true, gameId: "1" });
});

describe("UpdateGameForm for a sport the app does not know", () => {
  it("saves the other fields and leaves the metadata out", async () => {
    renderForm(unknownSport);
    fireEvent.click(screen.getByRole("radio", { name: "Private" }));

    expect(await savedInput()).toEqual({
      id: "1",
      startDate: "2026-03-10T19:00:00.000Z",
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

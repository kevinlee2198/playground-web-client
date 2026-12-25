import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { pickOption } from "../../helpers/pick-option";
import { renderWithMessages } from "../../helpers/render-with-messages";

const { mockCreateGame, push } = vi.hoisted(() => ({
  mockCreateGame: vi.fn(),
  push: vi.fn(),
}));

const place = {
  address: { city: "Boston", country: "USA" },
  coordinates: { latitude: 42.36, longitude: -71.06 },
};

vi.mock("@/app/[locale]/game/actions", () => ({ createGame: mockCreateGame }));
vi.mock("@/components/auth/page-person", () => ({ usePageSubject: () => "alice" }));
vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn() } }));
vi.mock("@/i18n/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("@/components/location/location-autocomplete", () => ({
  LocationAutocomplete: ({ onSelect }: { onSelect: (value: unknown) => void }) => (
    <button
      type="button"
      onClick={() => onSelect({ ...place, displayName: "Boston, USA" })}
    >
      Pick Boston
    </button>
  ),
}));

import { CreateGameForm } from "@/components/game/create-game-form";
import { toast } from "@/components/ui/toast";

async function choose(placeholder: string, option: string) {
  fireEvent.keyDown(await screen.findByPlaceholderText(placeholder), {
    key: "ArrowDown",
  });
  fireEvent.click(await screen.findByRole("option", { name: option }));
}

function openAdvancedOptions() {
  fireEvent.click(screen.getByRole("button", { name: "Advanced Options" }));
}

function type(label: RegExp, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function flip(name: string) {
  fireEvent.click(screen.getByRole("switch", { name }));
}

async function createdInput() {
  fireEvent.click(screen.getByRole("button", { name: "Create Game" }));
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
  it.each<[string, string | null, () => void | Promise<void>, object]>([
    ["Baseball", null, () => type(/innings/i, "7"), { baseball: { innings: 7 } }],
    [
      "Basketball",
      "3v3",
      () => type(/periods/i, "2"),
      { basketball: { format: "THREE_ON_THREE", periods: 2 } },
    ],
    [
      "Football",
      "Flag Football",
      () => type(/periods/i, "4"),
      { football: { format: "FLAG_FOOTBALL", periods: 4 } },
    ],
    [
      "Tennis",
      "Doubles",
      async () => {
        await pickOption("Best Of", "5");
        flip("Tiebreak in Final Set");
      },
      { tennis: { format: "DOUBLES", bestOf: 5, tiebreakFinalSet: true } },
    ],
    [
      "Pickleball",
      "Singles",
      async () => {
        await pickOption("Best Of", "1");
        await pickOption("Points Per Game", "15");
        await pickOption("Scoring Type", "Rally Scoring");
        flip("Win by Two");
      },
      {
        pickleball: {
          format: "SINGLES",
          bestOf: 1,
          pointsPerGame: 15,
          winByTwo: true,
          scoringType: "RALLY",
        },
      },
    ],
    [
      "Volleyball",
      "Beach",
      async () => {
        await pickOption("Best Of", "3");
        type(/points per set/i, "21");
        type(/points per final set/i, "15");
        flip("Win by Two");
      },
      {
        volleyball: {
          format: "BEACH",
          bestOf: 3,
          pointsPerSet: 21,
          pointsPerFinalSet: 15,
          winByTwo: true,
        },
      },
    ],
  ])("sends every value of a %s game under its own key", async (sport, format, fill, expected) => {
    renderWithMessages(<CreateGameForm />);
    await choose("Select a sport", sport);
    if (format) await choose("Select a format", format);
    openAdvancedOptions();
    await fill();

    const [[key, metadata]] = Object.entries(expected);
    expect(await createdInput()).toEqual({
      [key]: {
        requestId: expect.any(String),
        startDate: expect.any(String),
        visibility: "PUBLIC",
        statEntryMode: "OPEN",
        metadata,
      },
    });
  });

  it("sends the address and the coordinates of the place, without its label", async () => {
    renderWithMessages(<CreateGameForm />);
    await choose("Select a sport", "Baseball");
    fireEvent.click(screen.getByRole("button", { name: "Pick Boston" }));

    expect((await createdInput()).baseball.location).toStrictEqual(place);
  });

  it("opens the created game, without a message", async () => {
    renderWithMessages(<CreateGameForm />);
    await choose("Select a sport", "Baseball");
    await createdInput();

    await waitFor(() => expect(push).toHaveBeenCalledExactlyOnceWith("/game/1"));
    expect(toast.add).not.toHaveBeenCalled();
  });

  it("keeps the entries and the request id after a failure", async () => {
    mockCreateGame.mockResolvedValueOnce({ kind: "failed" });
    renderWithMessages(<CreateGameForm />);
    await choose("Select a sport", "Baseball");
    openAdvancedOptions();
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
    expect(first.baseball.requestId).toEqual(expect.any(String));
    expect(mockCreateGame.mock.calls[1][1]).toEqual(first);
  });

  it("a new form has another request id", async () => {
    async function requestIdOfANewForm() {
      mockCreateGame.mockClear();
      const { unmount } = renderWithMessages(<CreateGameForm />);
      await choose("Select a sport", "Baseball");
      const { requestId } = (await createdInput()).baseball;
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

import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { hoursFromNow, viewer } from "../../helpers/answerable-game";
import { renderWithMessages } from "../../helpers/render-with-messages";

vi.mock("@/features/game-page/participant-actions", () => ({ addAthlete: vi.fn() }));
vi.mock("@/features/game/answers/answer-game", () => ({ answerGame: vi.fn() }));
vi.mock("@/features/game-page/reads/read-guests", () => ({ readGuests: vi.fn() }));
vi.mock("@/lib/auth-client", () => ({ signInWithKeycloak: vi.fn() }));
vi.mock("@/components/auth/page-person", () => ({ usePageSubject: () => "alice" }));
vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn() } }));
const refresh = vi.fn();
vi.mock("@/i18n/navigation", () => ({ useRouter: () => ({ refresh }) }));

import { AnswerPanel } from "@/features/game-page/answer-panel";
import { addAthlete } from "@/features/game-page/participant-actions";
import { readGuests } from "@/features/game-page/reads/read-guests";
import type { GameDetailFragment } from "@/features/game/game-detail.generated";
import { GameAnswer } from "@/graphql/enums.generated";
import { signInWithKeycloak } from "@/lib/auth-client";
import {
  mockAnswers,
  mockGame,
  mockTeam,
  nothingAllowed,
  startInNewYork,
} from "../../../tests/fixtures/mock-data/games";
import { pickOption } from "../../helpers/pick-option";

const coming = { ...startInNewYork(hoursFromNow(48)), sides: [] };

function panel(overrides: Partial<GameDetailFragment>, isSignedIn = true, isComing = true) {
  return (
    <AnswerPanel
      game={mockGame({ id: "1", ...nothingAllowed, ...coming, ...overrides })}
      isComing={isComing}
      isSignedIn={isSignedIn}
    />
  );
}

const show = (...args: Parameters<typeof panel>) => renderWithMessages(panel(...args));
const buttons = () => screen.queryAllByRole("button").map(({ textContent }) => textContent);
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

const guests = (...names: string[]) => ({
  kind: "loaded" as const,
  data: {
    edges: names.map((displayName) => ({ node: { id: `guest-${displayName}`, displayName } })),
    pageInfo: { hasNextPage: false, endCursor: null },
  },
});

beforeEach(() => {
  vi.mocked(readGuests).mockReset().mockResolvedValue(guests());
  vi.mocked(addAthlete).mockReset().mockResolvedValue({ kind: "worked", data: {} } as never);
  refresh.mockReset();
});

describe("who may answer", () => {
  it("asks a visitor to sign in", () => {
    show({ canAnswer: true }, false);
    press("Sign in to answer");
    expect(signInWithKeycloak).toHaveBeenCalledOnce();
    expect(buttons()).toEqual(["Sign in to answer"]);
  });

  it("shows only the count to somebody who may not answer", () => {
    show({ answers: mockAnswers({ count: { in: 7, notAnswered: null, cannot: null } }) });
    expect(screen.getByText("7 in")).toBeInTheDocument();
    expect(screen.queryByText("Are you in?")).toBeNull();
    expect(buttons()).toEqual([]);
  });

  it("keeps the buttons for somebody who is in, whom the server no longer asks", () => {
    show({ canAnswer: false, viewerAthlete: viewer(GameAnswer.IN) });
    expect(buttons()).toEqual(["I'm in", "Can't make it"]);
  });

  it("lets somebody who waits say they can't come, also when they may no longer say I'm in", () => {
    show({
      canAnswer: false,
      places: 1,
      viewerAthlete: viewer(GameAnswer.WAITING, 1),
      answers: mockAnswers({
        count: { in: 1, notAnswered: null, cannot: null },
        waitingCount: 1,
      }),
    });
    expect(buttons()).toEqual(["On the waiting list", "Can't make it"]);
  });
});

it("goes away at the start, and reads the page again for what may be done from then on", () => {
  const { rerender, container } = show({ canAnswer: true });
  rerender(panel({ canAnswer: true }, true, false));
  expect(container).toBeEmptyDOMElement();
  expect(refresh).toHaveBeenCalledOnce();
});

describe("bringing somebody", () => {
  it.each([
    ["a player who may", { canBringGuest: true }, true],
    ["an organizer while a place is free", { canAddParticipants: true, places: 1 }, true],
    [
      "an organizer of a full game",
      {
        canAddParticipants: true,
        places: 1,
        answers: mockAnswers({ count: { in: 1, notAnswered: null, cannot: null } }),
      },
      false,
    ],
    ["an organizer of a league game", { canAddParticipants: true, kind: "REGULAR" as const }, false],
    ["anybody else", {}, false],
  ])("is offered to %s: %s", (_who, game, isOffered) => {
    show(game);
    expect(buttons().includes("Bring somebody")).toBe(isOffered);
  });

  it("keeps the typed name when somebody else takes the last place", async () => {
    const { rerender } = show({ canBringGuest: true });
    press("Bring somebody");
    fireEvent.change(await screen.findByLabelText(/^Name/), { target: { value: "Gus" } });

    rerender(panel({ canBringGuest: false }));

    expect(screen.getByLabelText(/^Name/)).toHaveValue("Gus");
    expect(screen.queryByText("Bring somebody", { selector: "button" })).toBeNull();
  });

  it("sends the name and the chosen team, with the same request id after a failure", async () => {
    vi.mocked(addAthlete).mockResolvedValueOnce({ kind: "failed" });
    show({ canBringGuest: true, sides: [mockTeam({ id: "7", name: "Reds" })] });
    press("Bring somebody");
    fireEvent.change(await screen.findByLabelText(/^Name/), { target: { value: "  Gus " } });
    await pickOption("Team", "Reds");

    press("Bring");
    await waitFor(() => expect(addAthlete).toHaveBeenCalledOnce());
    await waitFor(() => expect(screen.getByRole("button", { name: "Bring" })).toBeEnabled());
    expect(screen.getByLabelText(/^Name/)).toHaveValue("  Gus ");
    press("Bring");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    const [first, second] = vi.mocked(addAthlete).mock.calls.map(([, input]) => input);
    expect(first).toEqual({
      requestId: expect.any(String),
      gameId: "1",
      sideId: "7",
      athlete: { guestName: "Gus" },
    });
    expect(second).toEqual(first);
  });

  it.each([
    ["", "Required"],
    ["x".repeat(51), "Must be 50 characters or less"],
  ])("does not send a name that cannot be right", async (name, sentence) => {
    show({ canBringGuest: true });
    press("Bring somebody");
    fireEvent.change(await screen.findByLabelText(/^Name/), { target: { value: name } });
    press("Bring");
    expect(await screen.findByText(sentence)).toBeInTheDocument();
    expect(addAthlete).not.toHaveBeenCalled();
  });

  it("says to check a name the server refused", async () => {
    vi.mocked(addAthlete).mockResolvedValue({
      kind: "refused",
      error: { __typename: "InputError", reference: "reference-1" },
    });
    show({ canBringGuest: true });
    press("Bring somebody");
    fireEvent.change(await screen.findByLabelText(/^Name/), { target: { value: "Gus" } });
    press("Bring");
    expect(await screen.findByText("Check the name.")).toBeInTheDocument();
  });

  it("offers the people brought before", async () => {
    vi.mocked(readGuests).mockResolvedValue(guests("Gus"));
    show({ canBringGuest: true });
    press("Bring somebody");
    fireEvent.click(await screen.findByRole("button", { name: "Bring Gus" }));
    await waitFor(() =>
      expect(addAthlete).toHaveBeenCalledExactlyOnceWith("alice", {
        requestId: expect.any(String),
        gameId: "1",
        sideId: undefined,
        athlete: { guestId: "guest-Gus" },
      }),
    );
  });

  it("offers Retry when they could not be read, and the name can be sent all the same", async () => {
    vi.mocked(readGuests).mockResolvedValueOnce({ kind: "failed" });
    show({ canBringGuest: true });
    press("Bring somebody");
    expect(await screen.findByRole("button", { name: "Try again" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Bring" })).toBeEnabled();
  });
});

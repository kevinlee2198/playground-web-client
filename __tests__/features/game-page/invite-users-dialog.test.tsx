import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import messages from "../../../messages/en.json";
import type { GameDetailFragment } from "@/features/game/game-detail.generated";
import type { UserSearchResultFragment } from "@/features/search/user-search-result.generated";
import {
  belongsToGroup,
  mockAnswers,
  mockAskedAthletes,
  mockAthletes,
  mockGame,
  mockGuest,
  mockTeam,
  mockUserRef,
} from "../../../tests/fixtures/mock-data/games";
import { foundPeople } from "../../helpers/found-users";
import { pressOutsideDialog } from "../../helpers/press-outside";

const { mockSendInvitations, mockTakeBack, mockSearchUsers } = vi.hoisted(() => ({
  mockSendInvitations: vi.fn(),
  mockTakeBack: vi.fn(),
  mockSearchUsers: vi.fn(),
}));

vi.mock("@/features/game-page/invitation-actions", () => ({
  sendGameInvitations: mockSendInvitations,
  withdrawGameInvitations: mockTakeBack,
}));
vi.mock("@/features/search/reads/read-search-users", () => ({
  readSearchUsers: mockSearchUsers,
}));
vi.mock("@/components/auth/page-person", () => ({ usePageSubject: () => "alice" }));
vi.mock("@/components/auth/current-user", () => ({
  useCurrentUser: () => ({ user: { username: "olive" } }),
}));
vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn() } }));

import { InviteUsersDialog } from "@/features/game-page/invite-users-dialog";

function user(id: string, displayName: string): UserSearchResultFragment {
  return {
    id,
    username: displayName.toLowerCase().replace(" ", ""),
    firstName: null,
    lastName: null,
    displayName,
    viewerFollowsUser: false,
    userFollowsViewer: false,
    viewerSentFollowRequest: null,
    canSendMessage: false,
  };
}

const alice = user("10", "Alice Smith");
const bob = user("11", "Bob Jones");
const carol = user("12", "Carol King");
const me = user("13", "Olive Park");

const ref = ({ id, displayName }: UserSearchResultFragment) => mockUserRef(id, displayName);

const carolIsAsked = { answers: mockAnswers({ asked: mockAskedAthletes(ref(carol)) }) };
const nobodyIsAsked = { answers: mockAnswers() };

const refused = { kind: "refused", error: { __typename: "RefusedError", reference: "1" } };

function sent(...notInvited: string[]) {
  return { kind: "worked", data: { __typename: "SendGameInvitationsResponse", notInvited } };
}

function dialog(
  open: boolean,
  onOpenChange: (open: boolean) => void = vi.fn(),
  game: Partial<GameDetailFragment> = carolIsAsked,
) {
  return (
    <NextIntlClientProvider locale="en" messages={messages}>
      <InviteUsersDialog
        game={mockGame({ id: "7", ...game })}
        open={open}
        onOpenChange={onOpenChange}
      />
    </NextIntlClientProvider>
  );
}

const openDialog = (game?: Partial<GameDetailFragment>) => render(dialog(true, vi.fn(), game));

const searchBox = () => screen.getByRole("textbox", { name: "Search users to invite…" });

function search(text: string) {
  fireEvent.change(searchBox(), { target: { value: text } });
}

async function stage(name: string) {
  search("o");
  fireEvent.click(await screen.findByRole("button", { name: new RegExp(`^${name}`) }));
}

function pressButton(name: string) {
  const button = screen.getByRole("button", { name });
  button.focus();
  fireEvent.click(button);
}

const send = () => pressButton("Send Invitations");
const takeCarolBack = () => pressButton("Take back the invitation to Carol King");

beforeEach(() => {
  mockSearchUsers.mockResolvedValue(foundPeople(alice, bob, carol));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.resetAllMocks();
  delete (Element.prototype as Partial<Element>).getAnimations;
});

describe("InviteUsersDialog", () => {
  it("stays open after a press outside, and closes by the X", () => {
    const onOpenChange = vi.fn();
    render(dialog(true, onOpenChange));

    pressOutsideDialog();
    expect(onOpenChange).not.toHaveBeenCalled();

    pressButton("Close");
    expect(onOpenChange.mock.calls.map(([open]) => open)).toEqual([false]);
  });

  it("searches after typing and stages a picked user", async () => {
    openDialog();

    search(" o ");

    const aliceButton = await screen.findByRole("button", { name: /Alice Smith/ });
    expect(screen.getByRole("button", { name: /Bob Jones/ })).toBeInTheDocument();
    expect(mockSearchUsers).toHaveBeenCalledWith(
      { input: { query: "o" }, first: 10 },
      expect.any(AbortSignal),
    );

    fireEvent.click(aliceButton);

    expect(screen.getByRole("button", { name: "Remove Alice Smith" })).toBeInTheDocument();
    expect(searchBox()).toHaveValue("");
    expect(searchBox()).toHaveFocus();
    expect(screen.queryByRole("button", { name: /Bob Jones/ })).not.toBeInTheDocument();
  });

  it.each<[string, Partial<GameDetailFragment>]>([
    ["In", { sides: [mockTeam({ athletes: mockAthletes(ref(bob)) })] }],
    ["In", { sides: [], answers: mockAnswers({ withoutSide: mockAthletes(ref(bob)) }) }],
    ["Waiting", { sides: [], answers: mockAnswers({ waiting: mockAthletes(ref(bob)) }) }],
    ["Can't make it", { sides: [], answers: mockAnswers({ cannot: mockAthletes(ref(bob)) }) }],
    ["Not answered", { sides: [], answers: mockAnswers({ asked: mockAskedAthletes(ref(bob)) }) }],
  ])("shows a found person who has a place with their answer, not with a button: %s", async (answer, game) => {
    openDialog(game);
    await stage("Alice Smith");
    search("o");

    expect(await screen.findByText("Chosen")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Carol King/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^(Alice Smith|Bob Jones)/ })).toBeNull();
    const badges = [...document.querySelectorAll('[data-slot="badge"]')].map(
      ({ textContent }) => textContent,
    );
    expect(badges).toContain(answer);
  });

  it("starts over each time it opens", async () => {
    const { rerender } = openDialog();
    await stage("Alice Smith");
    search("b");
    await screen.findByRole("button", { name: /Bob Jones/ });

    rerender(dialog(false));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    rerender(dialog(true));

    expect(searchBox()).toHaveValue("");
    expect(screen.queryByRole("button", { name: "Remove Alice Smith" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Bob Jones/ })).not.toBeInTheDocument();
  });

  function holdTheClosingAnimation() {
    const { promise } = Promise.withResolvers<void>();
    Element.prototype.getAnimations = () => [{ finished: promise }] as unknown as Animation[];
  }

  it("starts over when it reopens during the closing animation", async () => {
    const { rerender } = openDialog();
    await stage("Alice Smith");
    holdTheClosingAnimation();

    rerender(dialog(false));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    rerender(dialog(true));

    expect(screen.queryByRole("button", { name: "Remove Alice Smith" })).not.toBeInTheDocument();
  });

  it("sends no search for what was typed just before it closed", () => {
    const { rerender } = openDialog();
    holdTheClosingAnimation();
    vi.useFakeTimers();
    search("o");

    rerender(dialog(false));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(1000));

    expect(mockSearchUsers).not.toHaveBeenCalled();
  });

  it("invites everybody who was chosen, and names the people who were left out", async () => {
    const dana = user("14", "Dana Cole");
    mockSearchUsers.mockResolvedValue(foundPeople(alice, bob, dana));
    mockSendInvitations.mockResolvedValue(sent(bob.id, dana.id));
    openDialog();
    await stage("Alice Smith");
    await stage("Bob Jones");
    await stage("Dana Cole");
    const statuses = screen.getAllByRole("status");

    send();

    const line = await screen.findByText("Not invited: Bob Jones and Dana Cole");
    expect(statuses).toContain(line.closest('[role="status"]'));
    expect(mockSendInvitations).toHaveBeenCalledExactlyOnceWith("alice", {
      gameId: "7",
      userIds: [alice.id, bob.id, dana.id],
    });
    expect(screen.queryByRole("button", { name: /^Remove/ })).not.toBeInTheDocument();
  });

  it("stops naming the people who were left out when someone is chosen", async () => {
    mockSendInvitations.mockResolvedValue(sent(bob.id));
    openDialog();
    await stage("Bob Jones");
    send();
    await screen.findByText("Not invited: Bob Jones");

    await stage("Alice Smith");

    expect(screen.queryByText(/Not invited/)).not.toBeInTheDocument();
  });

  it("keeps someone chosen while a send is under way", async () => {
    const answer = Promise.withResolvers<unknown>();
    mockSendInvitations.mockReturnValue(answer.promise);
    openDialog();
    await stage("Alice Smith");
    send();
    await screen.findByText("Sending…");
    await stage("Bob Jones");

    await act(async () => answer.resolve(sent()));

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Send Invitations" })).toBeEnabled(),
    );
    expect(screen.getByRole("button", { name: "Remove Bob Jones" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Remove Alice Smith" })).not.toBeInTheDocument();
    expect(screen.queryByText(/Not invited/)).not.toBeInTheDocument();
  });

  it("stays open while it sends, and keeps the chosen people after a failure", async () => {
    const answer = Promise.withResolvers<unknown>();
    mockSendInvitations.mockReturnValue(answer.promise);
    function Opened() {
      const [open, setOpen] = useState(true);
      return dialog(open, setOpen);
    }
    render(<Opened />);
    await stage("Alice Smith");
    send();
    await screen.findByText("Sending…");
    expect(screen.getByRole("button", { name: /^Take back/ })).toBeDisabled();

    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    const isOpenWhileSending = screen.queryByText("Sending…") !== null;
    await act(async () => answer.resolve({ kind: "failed" }));

    expect(isOpenWhileSending).toBe(true);
    expect(screen.getByRole("button", { name: "Remove Alice Smith" })).toBeInTheDocument();
  });

  it.each([
    ["sending", mockSendInvitations, send, sent()],
    ["taking back", mockTakeBack, takeCarolBack, { kind: "worked", data: {} }],
    ["refused sending", mockSendInvitations, send, refused],
    ["refused taking back", mockTakeBack, takeCarolBack, refused],
  ])("puts the focus on the title after %s", async (_case, action, press, outcome) => {
    action.mockResolvedValue(outcome);
    openDialog();
    await stage("Alice Smith");

    press();

    await waitFor(() =>
      expect(screen.getByRole("heading", { name: "Invite Users" })).toHaveFocus(),
    );
  });

  it("a refusal keeps the chosen people, and the focus of a person who went on typing", async () => {
    const answer = Promise.withResolvers<unknown>();
    mockSendInvitations.mockReturnValue(answer.promise);
    openDialog();
    await stage("Alice Smith");
    send();
    await screen.findByText("Sending…");
    searchBox().focus();

    await act(async () => answer.resolve(refused));

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Send Invitations" })).toBeEnabled(),
    );
    expect(searchBox()).toHaveFocus();
    expect(screen.getByRole("button", { name: "Remove Alice Smith" })).toBeInTheDocument();
  });
});

describe("taking an invitation back", () => {
  it("is offered for those who were asked and have not answered, and for nobody else", () => {
    openDialog({
      ...belongsToGroup,
      sides: [mockTeam({ athletes: mockAthletes(mockUserRef("20", "Ina")) })],
      answers: mockAnswers({
        withoutSide: mockAthletes(mockUserRef("21", "Finn")),
        waiting: mockAthletes(mockUserRef("22", "Will")),
        cannot: mockAthletes(mockUserRef("23", "Nora")),
        asked: mockAskedAthletes(ref(alice), ref(carol)),
      }),
    });

    const people = within(screen.getByRole("list")).getAllByRole("listitem");
    expect(people.map(({ textContent }) => textContent)).toEqual([
      "Alice Smith@aliceTake back",
      "Carol King@carolTake back",
    ]);
    expect(
      screen.getAllByRole("button", { name: /^Take back/ }).map(({ ariaLabel }) => ariaLabel),
    ).toEqual([
      "Take back the invitation to Alice Smith",
      "Take back the invitation to Carol King",
    ]);
  });

  it("is offered for those who can't make it when the game is in no group", async () => {
    mockTakeBack.mockResolvedValue({ kind: "worked", data: {} });
    openDialog({ answers: mockAnswers({ cannot: mockAthletes(ref(bob)), asked: [] }) });

    expect(screen.getByRole("heading", { name: "Can't make it" })).toBeInTheDocument();
    pressButton("Take back the invitation to Bob Jones");
    await waitFor(() =>
      expect(mockTakeBack).toHaveBeenCalledExactlyOnceWith("alice", {
        gameId: "7",
        athleteIds: ["athlete-11"],
      }),
    );
  });

  it("is not offered for oneself", () => {
    openDialog({
      answers: mockAnswers({
        cannot: mockAthletes(ref(me)),
        asked: mockAskedAthletes(ref(me), ref(carol)),
      }),
    });

    expect(
      screen.getAllByRole("button", { name: /^Take back/ }).map(({ ariaLabel }) => ariaLabel),
    ).toEqual(["Take back the invitation to Carol King"]);
    expect(screen.queryByRole("heading", { name: "Can't make it" })).not.toBeInTheDocument();
  });

  it.each([
    ["nobody is asked", mockAnswers({ asked: [] })],
    ["the server does not say who is asked", mockAnswers({ asked: null })],
  ])("has no list when %s", (_when, answers) => {
    openDialog({ answers });
    expect(screen.queryByRole("heading", { name: "Not answered" })).not.toBeInTheDocument();
  });

  it("names a person who has no account by the name the game has for them", () => {
    openDialog({ answers: mockAnswers({ asked: mockAskedAthletes(mockGuest("Gus")) }) });
    expect(
      screen.getByRole("button", { name: "Take back the invitation to Gus" }),
    ).toBeInTheDocument();
  });

  it("sends the id of that person's place, not of the person", async () => {
    mockTakeBack.mockResolvedValue({ kind: "worked", data: {} });
    openDialog();
    takeCarolBack();
    await waitFor(() =>
      expect(mockTakeBack).toHaveBeenCalledExactlyOnceWith("alice", {
        gameId: "7",
        athleteIds: ["athlete-12"],
      }),
    );
  });

  it("goes away with the place, and the person can be invited again", async () => {
    const { rerender } = openDialog();
    rerender(dialog(true, vi.fn(), nobodyIsAsked));

    expect(screen.queryByRole("button", { name: /^Take back/ })).not.toBeInTheDocument();
    search("o");
    expect(await screen.findByRole("button", { name: /^Carol King/ })).toBeInTheDocument();
  });

  it("keeps the dialog open and the other button still, without saying that it sends", async () => {
    const takenBack = Promise.withResolvers<unknown>();
    mockTakeBack.mockReturnValue(takenBack.promise);
    const onOpenChange = vi.fn();
    render(dialog(true, onOpenChange));
    await stage("Alice Smith");
    takeCarolBack();
    await waitFor(() => expect(screen.getByRole("button", { name: /^Take back/ })).toBeDisabled());

    expect(screen.getByRole("button", { name: "Send Invitations" })).toBeDisabled();
    expect(screen.queryByText("Sending…")).not.toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    await act(async () => takenBack.resolve({ kind: "failed" }));
    expect(onOpenChange).not.toHaveBeenCalled();

    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(onOpenChange).toHaveBeenCalledOnce();
  });
});

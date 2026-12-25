import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import messages from "../../../messages/en.json";
import type { GameInvitationFragment } from "@/components/game/invite-users-dialog.generated";
import { GameInvitationStatus } from "@/graphql/enums.generated";
import type { UserSearchResultFragment } from "@/components/search/user-search-result.generated";
import { foundPeople, type SearchAnswer } from "../../helpers/found-users";

const { mockReadInvitations, mockSendInvitations, mockCancelInvitation, mockSearchUsers } =
  vi.hoisted(() => ({
    mockReadInvitations: vi.fn(),
    mockSendInvitations: vi.fn(),
    mockCancelInvitation: vi.fn(),
    mockSearchUsers: vi.fn(),
  }));

vi.mock("@/app/[locale]/game/invitation-actions", () => ({
  sendGameInvitations: mockSendInvitations,
  cancelGameInvitation: mockCancelInvitation,
}));
vi.mock("@/app/api/read/game-invitations/read-game-invitations", () => ({
  readGameInvitations: mockReadInvitations,
}));
vi.mock("@/app/api/read/search-users/read-search-users", () => ({
  readSearchUsers: mockSearchUsers,
}));
vi.mock("@/components/auth/page-person", () => ({ usePageSubject: () => "alice" }));
vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn() } }));

import { InviteUsersDialog } from "@/components/game/invite-users-dialog";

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
  };
}

function invitation(id: string, invitee: UserSearchResultFragment, status: GameInvitationStatus): GameInvitationFragment {
  return {
    id,
    invitee: {
      __typename: "User",
      id: invitee.id,
      username: invitee.username,
      displayName: invitee.displayName,
    },
    status,
  };
}

const hiddenInvitation = {
  id: "inv-h",
  invitee: { __typename: "HiddenUser" },
  status: GameInvitationStatus.PENDING,
} as unknown as GameInvitationFragment;

function loaded(...invitations: GameInvitationFragment[]) {
  const only = (status: GameInvitationStatus) => ({
    edges: invitations.filter((sent) => sent.status === status).map((node) => ({ node })),
  });
  return {
    kind: "loaded",
    data: {
      pending: only(GameInvitationStatus.PENDING),
      accepted: only(GameInvitationStatus.ACCEPTED),
    },
  };
}

const refused = { kind: "refused", error: { __typename: "RefusedError", reference: "1" } };

function sent(invitations: GameInvitationFragment[], notInvited: string[] = []) {
  return {
    kind: "worked",
    data: { __typename: "SendGameInvitationsResponse", invitations, notInvited },
  };
}

const alice = user("10", "Alice Smith");
const bob = user("11", "Bob Jones");
const carol = user("12", "Carol King");

function dialog(open: boolean, onOpenChange: (open: boolean) => void = vi.fn()) {
  return (
    <NextIntlClientProvider locale="en" messages={messages}>
      <InviteUsersDialog gameId="7" open={open} onOpenChange={onOpenChange} />
    </NextIntlClientProvider>
  );
}

async function openDialog() {
  const view = render(dialog(true));
  await screen.findByText("Carol King");
  return view;
}

function search(text: string) {
  fireEvent.change(screen.getByPlaceholderText("Search users to invite…"), {
    target: { value: text },
  });
}

async function stage(name: string) {
  search("o");
  fireEvent.click(await screen.findByRole("button", { name: new RegExp(`^${name}`) }));
}

function send() {
  fireEvent.click(screen.getByRole("button", { name: "Send Invitations" }));
}

function cancelCarol() {
  fireEvent.click(screen.getByRole("button", { name: "Cancel invitation" }));
}

async function expectFreeButtons() {
  await waitFor(() => {
    expect(screen.getByRole("button", { name: "Cancel invitation" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Send Invitations" })).toBeEnabled();
  });
}

beforeEach(() => {
  mockReadInvitations.mockResolvedValue(loaded(invitation("inv-1", carol, "PENDING")));
  mockSearchUsers.mockResolvedValue(foundPeople(alice, bob, carol));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.resetAllMocks();
  delete (Element.prototype as Partial<Element>).getAnimations;
});

describe("InviteUsersDialog", () => {
  it("lists pending invitations, then accepted ones", async () => {
    mockReadInvitations.mockResolvedValue(
      loaded(
        invitation("inv-1", alice, "ACCEPTED"),
        invitation("inv-2", bob, "PENDING"),
        invitation("inv-3", carol, "PENDING"),
      ),
    );

    await openDialog();

    expect(screen.getAllByText(/^@/).map((line) => line.textContent)).toEqual([
      "@bobjones",
      "@carolking",
      "@alicesmith",
    ]);
    const badges = [...document.querySelectorAll('[data-slot="badge"]')];
    expect(badges.map((badge) => badge.textContent)).toEqual(["Pending", "Pending", "Accepted"]);
    expect(mockReadInvitations).toHaveBeenCalledExactlyOnceWith(
      { gameId: "7" },
      expect.any(AbortSignal),
    );
  });

  it("says it is loading the invitations, as text inside a status in the dialog, while they first load", async () => {
    mockReadInvitations.mockReturnValue(new Promise(() => {}));

    render(dialog(true));

    const dialogElement = await screen.findByRole("dialog");
    expect(within(dialogElement).getByRole("status")).toHaveTextContent("Loading…");
  });

  it("says it is searching in a status that was there, empty, before the search started, and empties it after", async () => {
    const results = Promise.withResolvers<SearchAnswer>();
    mockSearchUsers.mockReturnValue(results.promise);
    await openDialog();
    const [, searchStatus] = screen.getAllByRole("status");
    expect(searchStatus).toBeEmptyDOMElement();

    search("al");

    await waitFor(() => expect(searchStatus).toHaveTextContent("Searching…"));
    expect(screen.getAllByRole("status")).toContain(searchStatus);
    expect(screen.queryByText("No users found")).not.toBeInTheDocument();

    await act(async () => results.resolve(foundPeople(alice)));
    await waitFor(() => expect(searchStatus).toBeEmptyDOMElement());
  });

  it("stops saying that it is searching at once when the box is emptied", async () => {
    mockSearchUsers.mockReturnValue(new Promise(() => {}));
    await openDialog();
    const [, searchStatus] = screen.getAllByRole("status");
    search("al");
    await waitFor(() => expect(searchStatus).toHaveTextContent("Searching…"));

    search("");

    expect(searchStatus).toBeEmptyDOMElement();
  });

  it("searches after typing and stages a picked user", async () => {
    await openDialog();

    search(" o ");

    const aliceButton = await screen.findByRole("button", { name: /Alice Smith/ });
    expect(screen.getByRole("button", { name: /Bob Jones/ })).toBeInTheDocument();
    expect(mockSearchUsers).toHaveBeenCalledWith(
      { input: { query: "o" }, first: 10 },
      expect.any(AbortSignal),
    );

    fireEvent.click(aliceButton);

    expect(screen.getByRole("button", { name: "Remove Alice Smith" })).toBeInTheDocument();
    expect(screen.getByPlaceholderText("Search users to invite…")).toHaveValue("");
    expect(screen.queryByRole("button", { name: /Bob Jones/ })).not.toBeInTheDocument();
  });

  it("shows a found person who is invited or chosen with what they are, not with a button", async () => {
    mockReadInvitations.mockResolvedValue(
      loaded(invitation("inv-1", carol, "PENDING"), invitation("inv-2", bob, "ACCEPTED")),
    );
    await openDialog();
    await stage("Alice Smith");
    search("o");

    expect(await screen.findByText("Chosen")).toBeInTheDocument();
    expect(screen.getAllByText("Pending")).toHaveLength(2);
    expect(screen.getAllByText("Accepted")).toHaveLength(2);
    expect(
      screen.queryByRole("button", { name: /^(Alice Smith|Bob Jones|Carol King)/ }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("No users found")).not.toBeInTheDocument();
  });

  it("says that a search failed", async () => {
    mockSearchUsers.mockResolvedValue({ kind: "failed" });
    await openDialog();

    search("o");

    expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong. Try again.");
    expect(screen.queryByText("No users found")).not.toBeInTheDocument();
  });

  it("says that nobody was found, but not while typing", async () => {
    mockSearchUsers.mockResolvedValue(foundPeople());
    await openDialog();

    search("o");

    expect(await screen.findByText("No users found")).toBeInTheDocument();

    search("ob");

    expect(screen.queryByText("No users found")).not.toBeInTheDocument();
  });

  it("ignores an older search that answers after a newer one", async () => {
    const older = Promise.withResolvers<SearchAnswer>();
    const newer = Promise.withResolvers<SearchAnswer>();
    mockSearchUsers.mockReturnValueOnce(older.promise).mockReturnValueOnce(newer.promise);
    await openDialog();
    search("al");
    await waitFor(() => expect(mockSearchUsers).toHaveBeenCalledTimes(1));
    search("ali");
    await waitFor(() => expect(mockSearchUsers).toHaveBeenCalledTimes(2));

    await act(async () => newer.resolve(foundPeople(bob)));
    await act(async () => older.resolve(foundPeople(alice)));

    expect(screen.getByRole("button", { name: /Bob Jones/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Alice Smith/ })).not.toBeInTheDocument();
  });

  it("drops the results at once when the query is cleared", async () => {
    await openDialog();

    search("o");
    await screen.findByRole("button", { name: /Alice Smith/ });

    search("");

    expect(screen.queryByRole("button", { name: /Alice Smith/ })).not.toBeInTheDocument();
    expect(screen.queryByText("No users found")).not.toBeInTheDocument();
  });

  it("starts over and reloads the invitations each time it opens", async () => {
    const { rerender } = await openDialog();
    search("o");
    fireEvent.click(await screen.findByRole("button", { name: /Alice Smith/ }));
    search("b");
    await screen.findByRole("button", { name: /Bob Jones/ });

    rerender(dialog(false));
    await waitFor(() =>
      expect(screen.queryByPlaceholderText("Search users to invite…")).not.toBeInTheDocument(),
    );
    rerender(dialog(true));

    expect(await screen.findByText("Carol King")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("Search users to invite…")).toHaveValue("");
    expect(screen.queryByRole("button", { name: "Remove Alice Smith" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Bob Jones/ })).not.toBeInTheDocument();
    expect(mockReadInvitations).toHaveBeenCalledTimes(2);
  });

  function holdTheClosingAnimation() {
    const { promise } = Promise.withResolvers<void>();
    Element.prototype.getAnimations = () => [{ finished: promise }] as unknown as Animation[];
  }

  it("starts over, without the old list, when it reopens during the closing animation", async () => {
    const { rerender } = await openDialog();
    await stage("Alice Smith");
    const reload = Promise.withResolvers<unknown>();
    mockReadInvitations.mockReturnValueOnce(reload.promise);
    holdTheClosingAnimation();

    rerender(dialog(false));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    rerender(dialog(true));

    await waitFor(() => expect(mockReadInvitations).toHaveBeenCalledTimes(2));
    expect(screen.queryByText("Carol King")).not.toBeInTheDocument();

    await act(async () => reload.resolve(loaded()));
    expect(await screen.findByText("No invitations sent yet")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Remove Alice Smith" })).not.toBeInTheDocument();
  });

  it("sends no search for what was typed just before it closed", async () => {
    const { rerender } = await openDialog();
    holdTheClosingAnimation();
    vi.useFakeTimers();
    search("o");

    rerender(dialog(false));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(1000));

    expect(mockSearchUsers).not.toHaveBeenCalled();
  });

  it("names the people who were left out and lists the others", async () => {
    const dana = user("14", "Dana Cole");
    mockSearchUsers.mockResolvedValue(foundPeople(alice, bob, dana));
    mockSendInvitations.mockResolvedValue(
      sent([invitation("inv-3", alice, "PENDING")], [bob.id, dana.id]),
    );
    await openDialog();
    await stage("Alice Smith");
    await stage("Bob Jones");
    await stage("Dana Cole");
    const statuses = screen.getAllByRole("status");

    send();

    const line = await screen.findByText("Not invited: Bob Jones and Dana Cole");
    expect(statuses).toContain(line.closest('[role="status"]'));
    expect(mockSendInvitations).toHaveBeenCalledExactlyOnceWith("alice", "7", [
      alice.id,
      bob.id,
      dana.id,
    ]);
    expect(screen.getByText("@alicesmith")).toBeInTheDocument();
    expect(screen.getByText("Carol King")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Remove/ })).not.toBeInTheDocument();
    expect(mockReadInvitations).toHaveBeenCalledOnce();
  });

  it("stops naming the people who were left out when someone is chosen", async () => {
    mockSendInvitations.mockResolvedValue(sent([], [bob.id]));
    await openDialog();
    await stage("Bob Jones");
    send();
    await screen.findByText("Not invited: Bob Jones");

    await stage("Alice Smith");

    expect(screen.queryByText(/Not invited/)).not.toBeInTheDocument();
  });

  it("keeps someone chosen while a send is under way", async () => {
    const answer = Promise.withResolvers<unknown>();
    mockSendInvitations.mockReturnValue(answer.promise);
    await openDialog();
    await stage("Alice Smith");
    send();
    await screen.findByText("Sending…");
    await stage("Bob Jones");

    await act(async () => answer.resolve(sent([invitation("inv-3", alice, "PENDING")])));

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
    await screen.findByText("Carol King");
    await stage("Alice Smith");
    send();
    await screen.findByText("Sending…");

    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    const isOpenWhileSending = screen.queryByText("Sending…") !== null;
    await act(async () => answer.resolve({ kind: "failed" }));

    expect(isOpenWhileSending).toBe(true);
    expect(screen.getByRole("button", { name: "Remove Alice Smith" })).toBeInTheDocument();
  });

  it("a refusal reads the list again and keeps the chosen people", async () => {
    mockSendInvitations.mockResolvedValue(refused);
    await openDialog();
    await stage("Alice Smith");
    mockReadInvitations.mockResolvedValue(loaded(invitation("inv-4", bob, "PENDING")));

    send();

    expect(await screen.findByText("Bob Jones")).toBeInTheDocument();
    expect(screen.queryByText("Carol King")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Remove Alice Smith" })).toBeInTheDocument();
  });

  it("someone already invited appears once and is not named", async () => {
    mockSendInvitations
      .mockResolvedValueOnce(refused)
      .mockResolvedValueOnce(sent([invitation("inv-3", alice, "ACCEPTED")]));
    await openDialog();
    await stage("Alice Smith");
    mockReadInvitations.mockResolvedValue(loaded(invitation("inv-3", alice, "PENDING")));
    send();
    await screen.findByText("@alicesmith");
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Send Invitations" })).toBeEnabled(),
    );

    send();

    expect(await screen.findByText("Accepted")).toBeInTheDocument();
    expect(screen.getAllByText("Alice Smith")).toHaveLength(1);
    expect(screen.queryByText(/Not invited/)).not.toBeInTheDocument();
  });

  it("reads the list again when an invitation can no longer be cancelled", async () => {
    mockCancelInvitation.mockResolvedValue(refused);
    await openDialog();
    mockReadInvitations.mockResolvedValue(loaded(invitation("inv-1", carol, "ACCEPTED")));

    fireEvent.click(screen.getByRole("button", { name: "Cancel invitation" }));

    expect(await screen.findByText("Accepted")).toBeInTheDocument();
    expect(mockCancelInvitation).toHaveBeenCalledExactlyOnceWith("alice", "inv-1");
  });

  it.each([
    ["sending", mockSendInvitations, send],
    ["cancelling", mockCancelInvitation, cancelCarol],
  ])("a refusal moves the focus to the title, and frees the buttons while the list is read again: %s", async (_case, action, press) => {
    action.mockResolvedValue(refused);
    await openDialog();
    await stage("Alice Smith");
    const reading = Promise.withResolvers<unknown>();
    mockReadInvitations.mockReturnValueOnce(reading.promise);

    press();

    await waitFor(() => expect(mockReadInvitations).toHaveBeenCalledTimes(2));
    expect(screen.getByRole("heading", { name: "Invite Users" })).toHaveFocus();
    await expectFreeButtons();

    await act(async () => reading.resolve(loaded()));
    expect(await screen.findByText("No invitations sent yet")).toBeInTheDocument();
  });

  it("a refusal leaves the focus in the search box of a person who went on typing", async () => {
    const answer = Promise.withResolvers<unknown>();
    mockSendInvitations.mockReturnValue(answer.promise);
    await openDialog();
    await stage("Alice Smith");
    send();
    await screen.findByText("Sending…");
    const box = screen.getByPlaceholderText("Search users to invite…");
    box.focus();

    await act(async () => answer.resolve(refused));

    await waitFor(() => expect(mockReadInvitations).toHaveBeenCalledTimes(2));
    expect(box).toHaveFocus();
  });

  it.each([
    [
      "sending",
      mockSendInvitations,
      send,
      () => sent([invitation("inv-3", alice, "PENDING")]),
      () => expect(screen.getByText("@alicesmith")).toBeInTheDocument(),
    ],
    [
      "cancelling",
      mockCancelInvitation,
      cancelCarol,
      () => ({ kind: "worked", data: {} }),
      () => expect(screen.getByText("No invitations sent yet")).toBeInTheDocument(),
    ],
  ])("a list asked for before a change that worked does not undo it: %s", async (_case, action, press, outcome, expectChange) => {
    action.mockResolvedValueOnce(refused).mockResolvedValueOnce(outcome());
    await openDialog();
    await stage("Alice Smith");
    const older = Promise.withResolvers<unknown>();
    mockReadInvitations
      .mockReturnValueOnce(older.promise)
      .mockReturnValueOnce(new Promise(() => {}));
    press();
    await waitFor(() => expect(mockReadInvitations).toHaveBeenCalledTimes(2));
    await expectFreeButtons();

    press();
    await waitFor(expectChange);
    await act(async () => older.resolve(loaded(invitation("inv-1", carol, "PENDING"))));

    expectChange();
    expect(mockReadInvitations).toHaveBeenCalledTimes(3);
  });

  it("stays open while an invitation is being cancelled", async () => {
    const cancelled = Promise.withResolvers<unknown>();
    mockCancelInvitation.mockReturnValue(cancelled.promise);
    const onOpenChange = vi.fn();
    render(dialog(true, onOpenChange));
    const cancel = await screen.findByRole("button", { name: "Cancel invitation" });
    fireEvent.click(cancel);
    await waitFor(() => expect(cancel).toBeDisabled());

    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    await act(async () => cancelled.resolve({ kind: "failed" }));
    expect(onOpenChange).not.toHaveBeenCalled();

    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(onOpenChange).toHaveBeenCalledOnce();
  });

  it("does not say it is sending while an invitation is being cancelled", async () => {
    const cancelled = Promise.withResolvers<unknown>();
    mockCancelInvitation.mockReturnValue(cancelled.promise);
    await openDialog();
    await stage("Alice Smith");
    const cancel = screen.getByRole("button", { name: "Cancel invitation" });

    fireEvent.click(cancel);

    await waitFor(() => expect(cancel).toBeDisabled());
    expect(screen.getByRole("button", { name: "Send Invitations" })).toBeDisabled();
    expect(screen.queryByText("Sending…")).not.toBeInTheDocument();

    await act(async () => cancelled.resolve({ kind: "worked", data: {} }));
    expect(screen.queryByText("Carol King")).not.toBeInTheDocument();
  });

  describe("when the invitations cannot be loaded", () => {
    async function openFailedDialog() {
      render(dialog(true));
      return screen.findByRole("button", { name: "Try again" });
    }

    it.each(["failed", "notFound"])("shows the error, not an empty list: %s", async (kind) => {
      mockReadInvitations.mockResolvedValueOnce({ kind });

      await openFailedDialog();

      expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong");
      expect(screen.queryByText("No invitations sent yet")).not.toBeInTheDocument();
      expect(screen.queryByPlaceholderText("Search users to invite…")).not.toBeInTheDocument();
    });

    it("asks the person to sign in when that is why the list did not load", async () => {
      mockReadInvitations.mockResolvedValueOnce({ kind: "signIn" });

      await openFailedDialog();

      expect(screen.getByRole("alert")).toHaveTextContent("Sign in, then try again.");
    });

    it("loads the list on a retry, and moves the focus to the title", async () => {
      mockReadInvitations.mockResolvedValueOnce({ kind: "failed" });
      const retry = await openFailedDialog();
      retry.focus();

      fireEvent.click(retry);

      expect(await screen.findByText("Carol King")).toBeInTheDocument();
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      expect(screen.getByRole("heading", { name: "Invite Users" })).toHaveFocus();
    });

    it("keeps the error when the retry fails too", async () => {
      mockReadInvitations.mockResolvedValue({ kind: "failed" });
      const retry = await openFailedDialog();

      fireEvent.click(retry);
      expect(retry).toHaveAttribute("aria-busy", "true");

      await waitFor(() => expect(mockReadInvitations).toHaveBeenCalledTimes(2));
      await waitFor(() =>
        expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong"),
      );
      expect(screen.queryByText("No invitations sent yet")).not.toBeInTheDocument();
    });

    it("shows the error, not the old list, when it cannot be read after a refusal", async () => {
      mockSendInvitations.mockResolvedValue(refused);
      await openDialog();
      await stage("Alice Smith");
      mockReadInvitations.mockResolvedValueOnce({ kind: "failed" });

      send();

      expect(await screen.findByText("Something went wrong")).toBeInTheDocument();
      expect(screen.queryByText("Carol King")).not.toBeInTheDocument();
    });
  });

  describe("with a hidden invitee", () => {
    beforeEach(() => {
      mockReadInvitations.mockResolvedValue(
        loaded(invitation("inv-1", carol, "PENDING"), hiddenInvitation),
      );
      mockCancelInvitation.mockResolvedValue({ kind: "worked", data: {} });
    });

    it("shows a hidden invitee as Hidden player, without a username, and keeps its Cancel control", async () => {
      render(dialog(true));

      await screen.findByText("Hidden player");
      expect(screen.getAllByText(/^@/).map((line) => line.textContent)).toEqual([
        "@carolking",
      ]);
      const cancelButtons = screen.getAllByRole("button", { name: "Cancel invitation" });
      expect(cancelButtons).toHaveLength(2);

      fireEvent.click(cancelButtons[1]);

      await waitFor(() => expect(mockCancelInvitation).toHaveBeenCalledWith("alice", "inv-h"));
    });

    it("shows a visible invitee's name and username", async () => {
      render(dialog(true));

      expect(await screen.findByText("Carol King")).toBeInTheDocument();
      expect(screen.getByText("@carolking")).toBeInTheDocument();
    });
  });
});

import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import messages from "../../../messages/en.json";
import type { GameInvitationFragment } from "@/components/game/invite-users-dialog.generated";
import { GameInvitationStatus } from "@/graphql/enums.generated";
import type { UserSearchResultFragment } from "@/components/search/user-search-result.generated";
import { foundPeople, type SearchAnswer } from "../../helpers/found-users";

const { mockLoadInvitations, mockSendInvitations, mockCancelInvitation, mockSearchUsers } =
  vi.hoisted(() => ({
    mockLoadInvitations: vi.fn(),
    mockSendInvitations: vi.fn(),
    mockCancelInvitation: vi.fn(),
    mockSearchUsers: vi.fn(),
  }));

vi.mock("@/app/[locale]/game/invitation-actions", () => ({
  loadGameInvitations: mockLoadInvitations,
  sendGameInvitations: mockSendInvitations,
  cancelGameInvitation: mockCancelInvitation,
}));
vi.mock("@/app/api/read/search-users/read-search-users", () => ({
  readSearchUsers: mockSearchUsers,
}));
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

const alice = user("10", "Alice Smith");
const bob = user("11", "Bob Jones");
const carol = user("12", "Carol King");

function dialog(open: boolean) {
  return (
    <NextIntlClientProvider locale="en" messages={messages}>
      <InviteUsersDialog gameId="7" open={open} onOpenChange={vi.fn()} />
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

beforeEach(() => {
  mockLoadInvitations.mockResolvedValue({
    edges: [
      { node: invitation("inv-1", carol, "PENDING") },
      { node: invitation("inv-2", user("13", "Dan Gone"), "CANCELLED") },
    ],
  });
  mockSearchUsers.mockResolvedValue(foundPeople(alice, bob, carol));
});

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe("InviteUsersDialog", () => {
  it("loads the game's invitations when it opens, leaving out cancelled ones", async () => {
    render(dialog(true));

    expect(await screen.findByText("Carol King")).toBeInTheDocument();
    expect(screen.getByText("Pending")).toBeInTheDocument();
    expect(screen.queryByText("Dan Gone")).not.toBeInTheDocument();
    expect(mockLoadInvitations).toHaveBeenCalledWith("7");
  });

  it("names an accepted invitation Accepted, and a pending or unknown one Pending", async () => {
    mockLoadInvitations.mockResolvedValue({
      edges: [
        { node: invitation("inv-1", alice, "ACCEPTED") },
        { node: invitation("inv-2", bob, "PENDING") },
        { node: invitation("inv-3", carol, "DECLINED" as GameInvitationStatus) },
      ],
    });

    await openDialog();

    const badges = [...document.querySelectorAll('[data-slot="badge"]')];
    expect(badges.map((badge) => badge.textContent)).toEqual(["Accepted", "Pending", "Pending"]);
  });

  it("says it is loading the invitations, as text inside a status in the dialog, while they first load", async () => {
    mockLoadInvitations.mockReturnValue(new Promise(() => {}));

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

    await act(async () => results.resolve(foundPeople(alice)));
    await waitFor(() => expect(searchStatus).toBeEmptyDOMElement());
  });

  it("searches after typing, hides invited users and stages a picked user", async () => {
    await openDialog();

    search(" o ");

    const aliceButton = await screen.findByRole("button", { name: /Alice Smith/ });
    expect(screen.getByRole("button", { name: /Bob Jones/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Carol King/ })).not.toBeInTheDocument();
    expect(mockSearchUsers).toHaveBeenCalledWith({ input: { query: "o" }, first: 10 });

    fireEvent.click(aliceButton);

    expect(screen.getByRole("button", { name: "Remove Alice Smith" })).toBeInTheDocument();
    expect(screen.getByPlaceholderText("Search users to invite…")).toHaveValue("");
    expect(screen.queryByRole("button", { name: /Bob Jones/ })).not.toBeInTheDocument();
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
    expect(mockLoadInvitations).toHaveBeenCalledTimes(2);
  });

  it("shows the send results, then reloads the invitations on Invite More", async () => {
    mockSendInvitations.mockResolvedValue({
      success: true,
      results: [{ userId: alice.id, invitation: invitation("inv-3", alice, "PENDING"), error: null }],
    });
    await openDialog();
    search("o");
    fireEvent.click(await screen.findByRole("button", { name: /Alice Smith/ }));

    fireEvent.click(screen.getByRole("button", { name: "Send Invitations" }));

    expect(await screen.findByText("Invited")).toBeInTheDocument();
    expect(mockSendInvitations).toHaveBeenCalledWith("7", [alice.id]);

    fireEvent.click(screen.getByRole("button", { name: "Invite More" }));

    expect(await screen.findByText("Sent Invitations")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Remove Alice Smith" })).not.toBeInTheDocument();
    expect(mockLoadInvitations).toHaveBeenCalledTimes(2);
  });

  it("shows the spinner, not the staging step, while Invite More reloads", async () => {
    mockSendInvitations.mockResolvedValue({
      success: true,
      results: [{ userId: alice.id, invitation: invitation("inv-3", alice, "PENDING"), error: null }],
    });
    await openDialog();
    search("o");
    fireEvent.click(await screen.findByRole("button", { name: /Alice Smith/ }));
    fireEvent.click(screen.getByRole("button", { name: "Send Invitations" }));
    await screen.findByText("Invited");
    const reload = Promise.withResolvers<unknown>();
    mockLoadInvitations.mockReturnValueOnce(reload.promise);

    fireEvent.click(screen.getByRole("button", { name: "Invite More" }));

    expect(screen.queryByText("Sent Invitations")).not.toBeInTheDocument();
    expect(screen.queryByPlaceholderText("Search users to invite…")).not.toBeInTheDocument();
    await act(async () => reload.resolve({ edges: [] }));
    expect(await screen.findByText("No invitations sent yet")).toBeInTheDocument();
  });

  it("says it is loading the invitations in the status that was there before Invite More reloads them, and empties it after", async () => {
    mockSendInvitations.mockResolvedValue({
      success: true,
      results: [{ userId: alice.id, invitation: invitation("inv-3", alice, "PENDING"), error: null }],
    });
    await openDialog();
    search("o");
    fireEvent.click(await screen.findByRole("button", { name: /Alice Smith/ }));
    fireEvent.click(screen.getByRole("button", { name: "Send Invitations" }));
    await screen.findByText("Invited");
    const loadStatus = screen.getByRole("status");
    expect(loadStatus).toBeEmptyDOMElement();
    const reload = Promise.withResolvers<unknown>();
    mockLoadInvitations.mockReturnValueOnce(reload.promise);

    fireEvent.click(screen.getByRole("button", { name: "Invite More" }));

    await waitFor(() => expect(loadStatus).toHaveTextContent("Loading…"));
    expect(screen.getByRole("status")).toBe(loadStatus);

    await act(async () => reload.resolve({ edges: [] }));
    await waitFor(() => expect(loadStatus).toBeEmptyDOMElement());
  });

  it("does not say it is sending while an invitation is being cancelled", async () => {
    const cancelled = Promise.withResolvers<{ success: boolean }>();
    mockCancelInvitation.mockReturnValue(cancelled.promise);
    await openDialog();
    search("o");
    fireEvent.click(await screen.findByRole("button", { name: /Alice Smith/ }));
    const cancel = screen.getByRole("button", { name: "Cancel invitation" });

    fireEvent.click(cancel);

    await waitFor(() => expect(cancel).toBeDisabled());
    expect(screen.getByRole("button", { name: "Send Invitations" })).toBeDisabled();
    expect(screen.queryByText("Sending…")).not.toBeInTheDocument();

    await act(async () => cancelled.resolve({ success: true }));
    expect(screen.queryByText("Carol King")).not.toBeInTheDocument();
  });

  describe("when the invitations cannot be loaded", () => {
    async function openFailedDialog() {
      render(dialog(true));
      return screen.findByRole("button", { name: "Try again" });
    }

    it.each([
      ["answers with a failure", () => mockLoadInvitations.mockResolvedValueOnce(null)],
      ["is lost", () => mockLoadInvitations.mockRejectedValueOnce(new Error("offline"))],
    ])("shows the error, not an empty list, when the request %s", async (_case, fail) => {
      fail();

      await openFailedDialog();

      expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong");
      expect(screen.queryByText("No invitations sent yet")).not.toBeInTheDocument();
      expect(screen.queryByPlaceholderText("Search users to invite…")).not.toBeInTheDocument();
    });

    it("loads the list on a retry, and moves the focus to the title", async () => {
      mockLoadInvitations.mockResolvedValueOnce(null);
      const retry = await openFailedDialog();
      retry.focus();

      fireEvent.click(retry);

      expect(await screen.findByText("Carol King")).toBeInTheDocument();
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      expect(screen.getByRole("heading", { name: "Invite Users" })).toHaveFocus();
    });

    it("keeps the error when the retry fails too", async () => {
      mockLoadInvitations.mockResolvedValue(null);
      const retry = await openFailedDialog();

      fireEvent.click(retry);

      await waitFor(() => expect(mockLoadInvitations).toHaveBeenCalledTimes(2));
      await waitFor(() =>
        expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong"),
      );
      expect(screen.queryByText("No invitations sent yet")).not.toBeInTheDocument();
    });

    it("shows the error, not the old list, when the reload after a send fails", async () => {
      mockSendInvitations.mockResolvedValue({
        success: true,
        results: [{ userId: alice.id, invitation: { id: "inv-3" }, error: null }],
      });
      await openDialog();
      search("o");
      fireEvent.click(await screen.findByRole("button", { name: /Alice Smith/ }));
      fireEvent.click(screen.getByRole("button", { name: "Send Invitations" }));
      mockLoadInvitations.mockResolvedValueOnce(null);

      fireEvent.click(await screen.findByRole("button", { name: "Invite More" }));

      expect(await screen.findByText("Something went wrong")).toBeInTheDocument();
      expect(screen.queryByText("Carol King")).not.toBeInTheDocument();
    });
  });

  describe("with a hidden invitee", () => {
    beforeEach(() => {
      mockLoadInvitations.mockResolvedValue({
        edges: [
          { node: invitation("inv-1", carol, "PENDING") },
          { node: hiddenInvitation },
        ],
      });
      mockCancelInvitation.mockResolvedValue({ success: true });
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

      await waitFor(() => expect(mockCancelInvitation).toHaveBeenCalledWith("inv-h"));
    });

    it("shows a visible invitee's name and username", async () => {
      render(dialog(true));

      expect(await screen.findByText("Carol King")).toBeInTheDocument();
      expect(screen.getByText("@carolking")).toBeInTheDocument();
    });
  });
});

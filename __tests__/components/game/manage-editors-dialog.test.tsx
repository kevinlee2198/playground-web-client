import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Edge } from "@/lib/graphql-connection";
import { GameRole } from "@/graphql/enums.generated";
import type { GameMemberFragment } from "@/components/game/manage-editors-dialog.generated";
import type { UserSearchResultFragment } from "@/components/search/user-search-result.generated";
import { foundPeople, type SearchAnswer } from "../../helpers/found-users";
import { renderWithMessages } from "../../helpers/render-with-messages";

const { mockLoadMembers, mockAddEditor, mockRemoveEditor, mockTransfer, mockSearchUsers } =
  vi.hoisted(() => ({
    mockLoadMembers: vi.fn(),
    mockAddEditor: vi.fn(),
    mockRemoveEditor: vi.fn(),
    mockTransfer: vi.fn(),
    mockSearchUsers: vi.fn(),
  }));

vi.mock("@/app/[locale]/game/actions", () => ({
  loadGameMembers: mockLoadMembers,
  addGameEditor: mockAddEditor,
  removeGameEditor: mockRemoveEditor,
  transferGameOwnership: mockTransfer,
}));
vi.mock("@/app/api/read/search-users/read-search-users", () => ({
  readSearchUsers: mockSearchUsers,
}));
vi.mock("@/components/auth/page-person", () => ({ usePageSubject: () => "alice" }));
vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn() } }));

import { ManageEditorsDialog } from "@/components/game/manage-editors-dialog";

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

function member(id: string, u: UserSearchResultFragment, role: `${GameRole}`) {
  const node = { id, role, user: { __typename: "User", ...u } } as GameMemberFragment;
  return { cursor: id, node };
}

const owner = user("1", "Olivia Owner");
const erin = user("2", "Erin Editor");
const sam = user("3", "Sam Searched");
const tom = user("4", "Tom Typed");

const hiddenEditor = {
  cursor: "gm-9",
  node: { id: "gm-9", role: GameRole.EDITOR, user: { __typename: "HiddenUser" } },
} as unknown as Edge<GameMemberFragment>;

const worked = { kind: "worked", data: {} };
const refused = { kind: "refused", error: { __typename: "RefusedError", reference: "1" } };

function added(id: string, u: UserSearchResultFragment) {
  return { kind: "worked", data: { gameMember: member(id, u, "EDITOR").node } };
}

function dialog(open: boolean) {
  return <ManageEditorsDialog gameId="7" open={open} onOpenChange={vi.fn()} />;
}

async function openDialog() {
  const view = renderWithMessages(dialog(true));
  await screen.findByText("Erin Editor");
  return view;
}

function search(text: string) {
  fireEvent.change(screen.getByPlaceholderText("Search users…"), {
    target: { value: text },
  });
}

async function pressAdd() {
  search("s");
  await screen.findByText("Sam Searched");
  fireEvent.click(screen.getByRole("button", { name: "Add Editor" }));
}

async function confirm(name: string) {
  fireEvent.click(screen.getByRole("button", { name }));
  const question = await screen.findByRole("alertdialog");
  fireEvent.click(within(question).getByRole("button", { name }));
}

beforeEach(() => {
  mockLoadMembers.mockResolvedValue({
    members: [member("gm-1", owner, "OWNER"), member("gm-2", erin, "EDITOR")],
  });
  mockSearchUsers.mockResolvedValue(foundPeople(erin, sam));
});

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  delete (Element.prototype as Partial<Element>).getAnimations;
});

describe("ManageEditorsDialog", () => {
  it("loads the game's members when it opens", async () => {
    renderWithMessages(dialog(true));

    expect(await screen.findByText("Erin Editor")).toBeInTheDocument();
    expect(screen.getByText("Olivia Owner")).toBeInTheDocument();
    expect(mockLoadMembers).toHaveBeenCalledWith("7");
  });

  it("shows no role badge for a role it does not know", async () => {
    mockLoadMembers.mockResolvedValue({
      members: [member("gm-1", owner, "OWNER"), member("gm-2", erin, "SCORER" as GameRole)],
    });

    await openDialog();

    expect(screen.getByText("Owner")).toBeInTheDocument();
    expect(screen.queryByText(/SCORER/)).not.toBeInTheDocument();
    expect(document.querySelectorAll('[data-slot="badge"]')).toHaveLength(1);
  });

  it("says it is loading the editors, as text inside a status in the dialog, while the members first load", async () => {
    mockLoadMembers.mockReturnValue(new Promise(() => {}));

    renderWithMessages(dialog(true));

    const dialogElement = await screen.findByRole("dialog");
    expect(within(dialogElement).getByRole("status")).toHaveTextContent("Loading…");
  });

  it("says it is searching in a status that was there, empty, before the search started, and empties it after", async () => {
    const results = Promise.withResolvers<SearchAnswer>();
    mockSearchUsers.mockReturnValue(results.promise);
    await openDialog();
    const [, searchStatus] = screen.getAllByRole("status");
    expect(searchStatus).toBeEmptyDOMElement();

    search("s");

    await waitFor(() => expect(searchStatus).toHaveTextContent("Searching…"));
    expect(screen.getAllByRole("status")).toContain(searchStatus);

    await act(async () => results.resolve(foundPeople(sam)));
    await waitFor(() => expect(searchStatus).toBeEmptyDOMElement());
  });

  it("says it is loading the editors in the status that was there before it reloads after a transfer, and empties it after", async () => {
    mockTransfer.mockResolvedValue(worked);
    await openDialog();
    const [loadStatus] = screen.getAllByRole("status");
    expect(loadStatus).toBeEmptyDOMElement();
    const reload = Promise.withResolvers<unknown>();
    mockLoadMembers.mockReturnValueOnce(reload.promise);

    fireEvent.click(screen.getByRole("button", { name: "Transfer Ownership" }));
    const confirm = await screen.findByRole("alertdialog");
    fireEvent.click(
      Array.from(confirm.querySelectorAll("button")).find(
        (b) => b.textContent === "Transfer Ownership",
      )!,
    );

    await waitFor(() => expect(loadStatus).toHaveTextContent("Loading…"));
    expect(screen.getAllByRole("status")).toContain(loadStatus);

    await act(async () => reload.resolve({ members: [member("gm-1", owner, "OWNER")] }));
    await waitFor(() => expect(loadStatus).toBeEmptyDOMElement());
  });

  it("searches non-members and drops the results at once when the query is cleared", async () => {
    await openDialog();

    search(" s ");

    expect(await screen.findByText("Sam Searched")).toBeInTheDocument();
    expect(screen.getAllByText("Erin Editor")).toHaveLength(1);
    expect(mockSearchUsers).toHaveBeenCalledWith({ input: { query: "s" }, first: 10 });

    search("");

    expect(screen.queryByText("Sam Searched")).not.toBeInTheDocument();
  });

  it("ignores an older search that answers after a newer one", async () => {
    const older = Promise.withResolvers<SearchAnswer>();
    const newer = Promise.withResolvers<SearchAnswer>();
    mockSearchUsers.mockReturnValueOnce(older.promise).mockReturnValueOnce(newer.promise);
    await openDialog();
    search("s");
    await waitFor(() => expect(mockSearchUsers).toHaveBeenCalledTimes(1));
    search("to");
    await waitFor(() => expect(mockSearchUsers).toHaveBeenCalledTimes(2));

    await act(async () => newer.resolve(foundPeople(tom)));
    await act(async () => older.resolve(foundPeople(sam)));

    expect(screen.getByText("Tom Typed")).toBeInTheDocument();
    expect(screen.queryByText("Sam Searched")).not.toBeInTheDocument();
  });

  it("adds a searched user as an editor and clears the search", async () => {
    mockAddEditor.mockResolvedValue(added("gm-3", sam));
    await openDialog();
    search("s");
    await screen.findByText("Sam Searched");

    fireEvent.click(screen.getByRole("button", { name: "Add Editor" }));

    await waitFor(() =>
      expect(screen.getByPlaceholderText("Search users…")).toHaveValue(""),
    );
    expect(mockAddEditor).toHaveBeenCalledWith("alice", "7", sam.id);
    expect(screen.getByText("Sam Searched")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Remove Editor" })).toHaveLength(2);
  });

  it("adding someone who is already an editor lists them once", async () => {
    mockLoadMembers.mockResolvedValue({
      members: [member("gm-1", owner, "OWNER"), member("gm-2", erin, "EDITOR"), hiddenEditor],
    });
    mockAddEditor.mockResolvedValue(added("gm-9", sam));
    await openDialog();

    await pressAdd();

    await waitFor(() => expect(screen.queryByText("Hidden player")).not.toBeInTheDocument());
    expect(screen.getAllByText(/^@/).map((line) => line.textContent)).toEqual([
      "@oliviaowner",
      "@erineditor",
      "@samsearched",
    ]);
  });

  it("takes a removed editor out of the list and closes the question", async () => {
    mockRemoveEditor.mockResolvedValue(worked);
    await openDialog();

    await confirm("Remove Editor");

    expect(await screen.findByText("No editors yet")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(mockRemoveEditor).toHaveBeenCalledExactlyOnceWith("alice", "7", erin.id);
    expect(mockLoadMembers).toHaveBeenCalledOnce();
  });

  it.each([
    ["adding", mockAddEditor, pressAdd],
    ["removing", mockRemoveEditor, () => confirm("Remove Editor")],
    ["transferring", mockTransfer, () => confirm("Transfer Ownership")],
  ])("a refusal reads the list again: %s", async (_case, action, press) => {
    action.mockResolvedValue(refused);
    mockSearchUsers.mockResolvedValue(foundPeople(sam));
    await openDialog();
    mockLoadMembers.mockResolvedValue({
      members: [member("gm-1", owner, "OWNER"), member("gm-4", tom, "EDITOR")],
    });

    await press();

    expect(await screen.findByText("Tom Typed")).toBeInTheDocument();
    expect(screen.queryByText("Erin Editor")).not.toBeInTheDocument();
  });

  it.each([
    ["transfer", "Transfer Ownership", mockTransfer],
    ["removal", "Remove Editor", mockRemoveEditor],
  ])("a refused %s closes its dialog, a failed one keeps it open", async (_case, name, action) => {
    const failing = Promise.withResolvers<unknown>();
    action.mockReturnValueOnce(failing.promise).mockResolvedValueOnce(refused);
    await openDialog();
    await confirm(name);

    await act(async () => failing.resolve({ kind: "failed" }));
    const question = screen.getByRole("alertdialog");
    expect(mockLoadMembers).toHaveBeenCalledOnce();

    fireEvent.click(within(question).getByRole("button", { name }));

    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(mockLoadMembers).toHaveBeenCalledTimes(2);
  });

  it("starts over and reloads the members each time it opens", async () => {
    const { rerender } = await openDialog();
    search("s");
    await screen.findByText("Sam Searched");

    rerender(dialog(false));
    await waitFor(() =>
      expect(screen.queryByPlaceholderText("Search users…")).not.toBeInTheDocument(),
    );
    mockLoadMembers.mockResolvedValue({ members: [member("gm-1", owner, "OWNER")] });
    rerender(dialog(true));

    expect(await screen.findByText("No editors yet")).toBeInTheDocument();
    expect(screen.queryByText("Erin Editor")).not.toBeInTheDocument();
    expect(screen.getByPlaceholderText("Search users…")).toHaveValue("");
    expect(screen.queryByText("Sam Searched")).not.toBeInTheDocument();
    expect(mockLoadMembers).toHaveBeenCalledTimes(2);
  });

  it("reloads the members after ownership is transferred", async () => {
    mockTransfer.mockResolvedValue(worked);
    await openDialog();
    mockLoadMembers.mockResolvedValue({
      members: [member("gm-1", owner, "EDITOR"), member("gm-2", erin, "OWNER")],
    });

    fireEvent.click(screen.getByRole("button", { name: "Transfer Ownership" }));
    const confirm = await screen.findByRole("alertdialog");
    fireEvent.click(
      Array.from(confirm.querySelectorAll("button")).find(
        (b) => b.textContent === "Transfer Ownership",
      )!,
    );

    await waitFor(() => expect(mockLoadMembers).toHaveBeenCalledTimes(2));
    expect(mockTransfer).toHaveBeenCalledWith("alice", "7", erin.id);
    await waitFor(() =>
      expect(screen.getAllByRole("button", { name: "Transfer Ownership" })).toHaveLength(1),
    );
  });

  it("does not show a search that answered after the dialog closed", async () => {
    const late = Promise.withResolvers<SearchAnswer>();
    mockSearchUsers.mockReturnValueOnce(late.promise);
    const { rerender } = await openDialog();
    search("s");
    await waitFor(() => expect(mockSearchUsers).toHaveBeenCalledTimes(1));

    rerender(dialog(false));
    await waitFor(() =>
      expect(screen.queryByPlaceholderText("Search users…")).not.toBeInTheDocument(),
    );
    await act(async () => late.resolve(foundPeople(sam)));
    rerender(dialog(true));

    expect(await screen.findByText("Erin Editor")).toBeInTheDocument();
    expect(screen.queryByText("Sam Searched")).not.toBeInTheDocument();
  });

  it("shows the spinner, not a member list that answered after the close, while it reloads", async () => {
    const first = Promise.withResolvers<unknown>();
    const second = Promise.withResolvers<unknown>();
    mockLoadMembers.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const { rerender } = renderWithMessages(dialog(true));
    await waitFor(() => expect(mockLoadMembers).toHaveBeenCalledTimes(1));

    rerender(dialog(false));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await act(async () =>
      first.resolve({ members: [member("gm-1", owner, "OWNER"), member("gm-2", erin, "EDITOR")] }),
    );
    rerender(dialog(true));

    await waitFor(() => expect(mockLoadMembers).toHaveBeenCalledTimes(2));
    expect(screen.queryByText("Erin Editor")).not.toBeInTheDocument();
    expect(screen.queryByPlaceholderText("Search users…")).not.toBeInTheDocument();

    await act(async () => second.resolve({ members: [member("gm-1", owner, "OWNER")] }));
    expect(await screen.findByText("No editors yet")).toBeInTheDocument();
  });

  it("shows the spinner, not the old list, when it reopens during the closing animation", async () => {
    const { rerender } = await openDialog();
    const reload = Promise.withResolvers<unknown>();
    mockLoadMembers.mockReturnValueOnce(reload.promise);

    const exitAnimation = Promise.withResolvers<void>();
    Element.prototype.getAnimations = () =>
      [{ finished: exitAnimation.promise }] as unknown as Animation[];

    rerender(dialog(false));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    rerender(dialog(true));

    await waitFor(() => expect(mockLoadMembers).toHaveBeenCalledTimes(2));
    expect(screen.queryByText("Erin Editor")).not.toBeInTheDocument();
    expect(screen.queryByPlaceholderText("Search users…")).not.toBeInTheDocument();

    await act(async () => reload.resolve({ members: [member("gm-1", owner, "OWNER")] }));
    expect(await screen.findByText("No editors yet")).toBeInTheDocument();
  });

  it("shows the spinner, not the old list, while it reloads after a transfer", async () => {
    mockTransfer.mockResolvedValue(worked);
    await openDialog();
    const reload = Promise.withResolvers<unknown>();
    mockLoadMembers.mockReturnValueOnce(reload.promise);

    fireEvent.click(screen.getByRole("button", { name: "Transfer Ownership" }));
    const confirm = await screen.findByRole("alertdialog");
    fireEvent.click(
      Array.from(confirm.querySelectorAll("button")).find(
        (b) => b.textContent === "Transfer Ownership",
      )!,
    );

    await waitFor(() => expect(mockLoadMembers).toHaveBeenCalledTimes(2));
    expect(screen.queryByText("Erin Editor")).not.toBeInTheDocument();
    expect(screen.queryByPlaceholderText("Search users…")).not.toBeInTheDocument();
    await act(async () => reload.resolve({ members: [member("gm-1", owner, "OWNER")] }));
    expect(await screen.findByText("No editors yet")).toBeInTheDocument();
  });

  describe("when the members cannot be loaded", () => {
    async function openFailedDialog() {
      renderWithMessages(dialog(true));
      return screen.findByRole("button", { name: "Try again" });
    }

    it.each([
      ["answers with a failure", () => mockLoadMembers.mockResolvedValueOnce(null)],
      ["is lost", () => mockLoadMembers.mockRejectedValueOnce(new Error("offline"))],
    ])("shows the error, not an empty list, when the request %s", async (_case, fail) => {
      fail();

      await openFailedDialog();

      expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong");
      expect(screen.queryByText("No editors yet")).not.toBeInTheDocument();
      expect(screen.queryByPlaceholderText("Search users…")).not.toBeInTheDocument();
    });

    it("loads the list on a retry, and moves the focus to the title", async () => {
      mockLoadMembers.mockResolvedValueOnce(null);
      const retry = await openFailedDialog();
      retry.focus();

      fireEvent.click(retry);

      expect(await screen.findByText("Erin Editor")).toBeInTheDocument();
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      expect(screen.getByRole("heading", { name: "Manage Editors" })).toHaveFocus();
    });

    it("keeps the error when the retry fails too", async () => {
      mockLoadMembers.mockResolvedValue(null);
      const retry = await openFailedDialog();

      fireEvent.click(retry);

      await waitFor(() => expect(mockLoadMembers).toHaveBeenCalledTimes(2));
      await waitFor(() =>
        expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong"),
      );
      expect(screen.queryByText("No editors yet")).not.toBeInTheDocument();
    });

    it("shows the error, not the old list, when the reload after a transfer fails", async () => {
      mockTransfer.mockResolvedValue(worked);
      await openDialog();
      mockLoadMembers.mockResolvedValueOnce(null);

      fireEvent.click(screen.getByRole("button", { name: "Transfer Ownership" }));
      const confirm = await screen.findByRole("alertdialog");
      fireEvent.click(within(confirm).getByRole("button", { name: "Transfer Ownership" }));

      expect(await screen.findByText("Something went wrong")).toBeInTheDocument();
      expect(screen.queryByText("Erin Editor")).not.toBeInTheDocument();
    });

    it("starts over when it opens again", async () => {
      mockLoadMembers.mockResolvedValueOnce(null);
      const { rerender } = renderWithMessages(dialog(true));
      await screen.findByRole("button", { name: "Try again" });

      rerender(dialog(false));
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      rerender(dialog(true));

      expect(await screen.findByText("Erin Editor")).toBeInTheDocument();
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });
  });

  describe("with a hidden editor", () => {
    beforeEach(() => {
      mockLoadMembers.mockResolvedValue({
        members: [member("gm-1", owner, "OWNER"), member("gm-2", erin, "EDITOR"), hiddenEditor],
      });
    });

    it("shows a hidden editor as Hidden player, without a username", async () => {
      renderWithMessages(dialog(true));

      await screen.findByText("Hidden player");
      expect(screen.getAllByText(/^@/).map((line) => line.textContent)).toEqual([
        "@oliviaowner",
        "@erineditor",
      ]);
    });

    it("offers no transfer or remove control on a hidden editor", async () => {
      renderWithMessages(dialog(true));

      await screen.findByText("Hidden player");
      expect(screen.getAllByRole("button", { name: "Transfer Ownership" })).toHaveLength(1);
      expect(screen.getAllByRole("button", { name: "Remove Editor" })).toHaveLength(1);
    });

    it("transfers ownership to a visible editor by account id", async () => {
      mockTransfer.mockResolvedValue(worked);
      renderWithMessages(dialog(true));

      const [erinTransfer] = await screen.findAllByRole("button", { name: "Transfer Ownership" });
      fireEvent.click(erinTransfer);
      await screen.findByText(
        "Are you sure you want to transfer ownership to Erin Editor? You will become an editor.",
      );
      fireEvent.click(screen.getByRole("button", { name: "Transfer Ownership" }));

      await waitFor(() => expect(mockTransfer).toHaveBeenCalledWith("alice", "7", erin.id));
    });
  });
});

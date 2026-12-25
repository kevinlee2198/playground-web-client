import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GameRole } from "@/graphql/enums.generated";
import type { GameMemberFragment } from "@/components/game/manage-editors-dialog.generated";
import type { UserSearchResultFragment } from "@/components/search/user-search-result.generated";
import { foundPeople, type SearchAnswer } from "../../helpers/found-users";
import { renderWithMessages } from "../../helpers/render-with-messages";

const { mockReadMembers, mockAddEditor, mockRemoveEditor, mockTransfer, mockSearchUsers } =
  vi.hoisted(() => ({
    mockReadMembers: vi.fn(),
    mockAddEditor: vi.fn(),
    mockRemoveEditor: vi.fn(),
    mockTransfer: vi.fn(),
    mockSearchUsers: vi.fn(),
  }));

vi.mock("@/app/[locale]/game/actions", () => ({
  addGameEditor: mockAddEditor,
  removeGameEditor: mockRemoveEditor,
  transferGameOwnership: mockTransfer,
}));
vi.mock("@/app/api/read/game-members/read-game-members", () => ({
  readGameMembers: mockReadMembers,
}));
vi.mock("@/app/api/read/search-users/read-search-users", () => ({
  readSearchUsers: mockSearchUsers,
}));
vi.mock("@/components/auth/page-person", () => ({ usePageSubject: () => "alice" }));
vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn() } }));

import { ManageEditorsDialog } from "@/components/game/manage-editors-dialog";
import { toast } from "@/components/ui/toast";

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
  return { id, role, user: { __typename: "User", ...u } } as GameMemberFragment;
}

function loaded(...members: GameMemberFragment[]) {
  return { kind: "loaded", data: { edges: members.map((node) => ({ node })) } };
}

const owner = user("1", "Olivia Owner");
const erin = user("2", "Erin Editor");
const sam = user("3", "Sam Searched");
const tom = user("4", "Tom Typed");

const hiddenEditor = {
  id: "gm-9",
  role: GameRole.EDITOR,
  user: { __typename: "HiddenUser" },
} as unknown as GameMemberFragment;

const worked = { kind: "worked", data: {} };
const refused = { kind: "refused", error: { __typename: "RefusedError", reference: "1" } };

function added(id: string, u: UserSearchResultFragment) {
  return { kind: "worked", data: { gameMember: member(id, u, "EDITOR") } };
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
  mockReadMembers.mockResolvedValue(
    loaded(member("gm-1", owner, "OWNER"), member("gm-2", erin, "EDITOR")),
  );
  mockSearchUsers.mockResolvedValue(foundPeople(erin, sam));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.resetAllMocks();
  delete (Element.prototype as Partial<Element>).getAnimations;
});

describe("ManageEditorsDialog", () => {
  it("loads the game's members when it opens", async () => {
    renderWithMessages(dialog(true));

    expect(await screen.findByText("Erin Editor")).toBeInTheDocument();
    expect(screen.getByText("Olivia Owner")).toBeInTheDocument();
    expect(mockReadMembers).toHaveBeenCalledWith({ gameId: "7" }, expect.any(AbortSignal));
  });

  it("shows no role badge for a role it does not know", async () => {
    mockReadMembers.mockResolvedValue(
      loaded(member("gm-1", owner, "OWNER"), member("gm-2", erin, "SCORER" as GameRole)),
    );

    await openDialog();

    expect(screen.getByText("Owner")).toBeInTheDocument();
    expect(screen.queryByText(/SCORER/)).not.toBeInTheDocument();
    expect(document.querySelectorAll('[data-slot="badge"]')).toHaveLength(1);
  });

  it("says it is loading the editors, as text inside a status in the dialog, while the members first load", async () => {
    const load = Promise.withResolvers<unknown>();
    mockReadMembers.mockReturnValue(load.promise);

    renderWithMessages(dialog(true));

    const dialogElement = await screen.findByRole("dialog");
    const loadStatus = within(dialogElement).getByRole("status");
    expect(loadStatus).toHaveTextContent("Loading…");

    await act(async () => load.resolve(loaded(member("gm-1", owner, "OWNER"))));
    await waitFor(() => expect(loadStatus).toBeEmptyDOMElement());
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
    expect(screen.queryByText("No users found")).not.toBeInTheDocument();

    await act(async () => results.resolve(foundPeople(sam)));
    await waitFor(() => expect(searchStatus).toBeEmptyDOMElement());
  });

  it("stops saying that it is searching at once when the box is emptied", async () => {
    mockSearchUsers.mockReturnValue(new Promise(() => {}));
    await openDialog();
    const [, searchStatus] = screen.getAllByRole("status");
    search("s");
    await waitFor(() => expect(searchStatus).toHaveTextContent("Searching…"));

    search("");

    expect(searchStatus).toBeEmptyDOMElement();
  });

  it("offers to add only who is not in the list, and drops the results at once when the query is cleared", async () => {
    await openDialog();

    search(" s ");

    expect(await screen.findByText("Sam Searched")).toBeInTheDocument();
    expect(screen.getAllByText("Erin Editor")).toHaveLength(2);
    expect(screen.getAllByText("Editor")).toHaveLength(2);
    expect(screen.getAllByRole("button", { name: "Add Editor" })).toHaveLength(1);
    expect(mockSearchUsers).toHaveBeenCalledWith(
      { input: { query: "s" }, first: 10 },
      expect.any(AbortSignal),
    );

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

  it("says that a search failed", async () => {
    mockSearchUsers.mockResolvedValue({ kind: "failed" });
    await openDialog();

    search("s");

    expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong. Try again.");
    expect(screen.queryByText("No users found")).not.toBeInTheDocument();
  });

  it("says that nobody was found, but not while typing", async () => {
    mockSearchUsers.mockResolvedValue(foundPeople());
    await openDialog();

    search("s");

    expect(await screen.findByText("No users found")).toBeInTheDocument();

    search("sa");

    expect(screen.queryByText("No users found")).not.toBeInTheDocument();
  });

  it("adds a searched user as an editor and clears the search", async () => {
    mockAddEditor.mockResolvedValue(added("gm-3", sam));
    await openDialog();

    await pressAdd();

    await waitFor(() =>
      expect(screen.getByPlaceholderText("Search users…")).toHaveValue(""),
    );
    expect(mockAddEditor).toHaveBeenCalledWith("alice", "7", sam.id);
    expect(screen.getByText("Sam Searched")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Remove Editor" })).toHaveLength(2);
  });

  it("adding someone who is already an editor lists them once", async () => {
    mockReadMembers.mockResolvedValue(
      loaded(member("gm-1", owner, "OWNER"), member("gm-2", erin, "EDITOR"), hiddenEditor),
    );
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
    await waitFor(() => expect(screen.getByRole("heading", { name: "Manage Editors" })).toHaveFocus());
    expect(mockRemoveEditor).toHaveBeenCalledExactlyOnceWith("alice", "7", erin.id);
    expect(mockReadMembers).toHaveBeenCalledOnce();
  });

  it.each([
    ["adding", mockAddEditor, pressAdd],
    ["removing", mockRemoveEditor, () => confirm("Remove Editor")],
    ["transferring", mockTransfer, () => confirm("Transfer Ownership")],
  ])("a refusal reads the list again: %s", async (_case, action, press) => {
    action.mockResolvedValue(refused);
    mockSearchUsers.mockResolvedValue(foundPeople(sam));
    await openDialog();
    mockReadMembers.mockResolvedValue(loaded(member("gm-1", owner, "OWNER"), member("gm-4", tom, "EDITOR")));

    await press();

    expect(await screen.findByText("Tom Typed")).toBeInTheDocument();
    expect(screen.queryByText("Erin Editor")).not.toBeInTheDocument();
  });

  it("keeps the list and frees its buttons while it is read again after a refusal", async () => {
    mockRemoveEditor.mockResolvedValue(refused);
    await openDialog();
    const reading = Promise.withResolvers<unknown>();
    mockReadMembers.mockReturnValueOnce(reading.promise);

    await confirm("Remove Editor");

    await waitFor(() => expect(mockReadMembers).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(screen.getByText("Erin Editor")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Remove Editor" })).toBeEnabled();

    await act(async () => reading.resolve(loaded(member("gm-1", owner, "OWNER"))));
    expect(await screen.findByText("No editors yet")).toBeInTheDocument();
  });

  it.each([
    ["adding", mockAddEditor, pressAdd, () => added("gm-3", sam), "Sam Searched"],
    ["removing", mockRemoveEditor, () => confirm("Remove Editor"), () => worked, "No editors yet"],
  ])("a list asked for before a change that worked does not undo it: %s", async (_case, action, press, outcome, shown) => {
    mockSearchUsers.mockResolvedValue(foundPeople(sam));
    action.mockResolvedValueOnce(refused).mockResolvedValueOnce(outcome());
    await openDialog();
    const older = Promise.withResolvers<unknown>();
    const newer = Promise.withResolvers<unknown>();
    mockReadMembers.mockReturnValueOnce(older.promise).mockReturnValueOnce(newer.promise);
    await press();
    await waitFor(() => expect(mockReadMembers).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());

    await press();
    await waitFor(() => expect(action).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByPlaceholderText("Search users…")).toHaveValue(""));
    await waitFor(() => expect(mockReadMembers).toHaveBeenCalledTimes(3));
    await act(async () =>
      older.resolve(loaded(member("gm-1", owner, "OWNER"), member("gm-2", erin, "EDITOR"))),
    );

    expect(screen.getByText(shown)).toBeInTheDocument();
  });

  it.each([
    ["transfer", "Transfer Ownership", mockTransfer],
    ["removal", "Remove Editor", mockRemoveEditor],
  ])("a refused %s closes its dialog, one being sent or failed keeps it open", async (_case, name, action) => {
    const failing = Promise.withResolvers<unknown>();
    action.mockReturnValueOnce(failing.promise).mockResolvedValueOnce(refused);
    await openDialog();
    await confirm(name);

    fireEvent.keyDown(screen.getByRole("alertdialog"), { key: "Escape" });
    const sending = within(screen.getByRole("alertdialog")).getByRole("button", { name });
    const keepsFocusWhileSending = sending.getAttribute("aria-disabled") === "true";
    await act(async () => failing.resolve({ kind: "failed" }));
    const question = screen.getByRole("alertdialog");
    expect(keepsFocusWhileSending).toBe(true);

    fireEvent.click(within(question).getByRole("button", { name }));

    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    await waitFor(() =>
      expect(screen.getByRole("heading", { name: "Manage Editors" })).toHaveFocus(),
    );
    expect(toast.add).not.toHaveBeenCalledWith(expect.objectContaining({ type: "success" }));
  });

  it("starts over and reloads the members each time it opens", async () => {
    const { rerender } = await openDialog();
    search("s");
    await screen.findByText("Sam Searched");

    rerender(dialog(false));
    await waitFor(() =>
      expect(screen.queryByPlaceholderText("Search users…")).not.toBeInTheDocument(),
    );
    mockReadMembers.mockResolvedValue(loaded(member("gm-1", owner, "OWNER")));
    rerender(dialog(true));

    expect(await screen.findByText("No editors yet")).toBeInTheDocument();
    expect(screen.queryByText("Erin Editor")).not.toBeInTheDocument();
    expect(screen.getByPlaceholderText("Search users…")).toHaveValue("");
    expect(screen.queryByText("Sam Searched")).not.toBeInTheDocument();
    expect(mockReadMembers).toHaveBeenCalledTimes(2);
  });

  it("closes when ownership was transferred, without reading the members again", async () => {
    mockTransfer.mockResolvedValue(worked);
    const onOpenChange = vi.fn();
    renderWithMessages(<ManageEditorsDialog gameId="7" open onOpenChange={onOpenChange} />);
    await screen.findByText("Erin Editor");

    await confirm("Transfer Ownership");

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(mockReadMembers).toHaveBeenCalledOnce();
    expect(toast.add).toHaveBeenCalledExactlyOnceWith({
      title: "Ownership transferred successfully",
      type: "success",
    });
  });

  it("stays open while a change is sent", async () => {
    const answer = Promise.withResolvers<unknown>();
    mockAddEditor.mockReturnValue(answer.promise);
    const onOpenChange = vi.fn();
    renderWithMessages(<ManageEditorsDialog gameId="7" open onOpenChange={onOpenChange} />);
    await screen.findByText("Erin Editor");
    await pressAdd();
    await waitFor(() => expect(screen.getByRole("button", { name: "Add Editor" })).toBeDisabled());

    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    await act(async () => answer.resolve({ kind: "failed" }));
    expect(onOpenChange).not.toHaveBeenCalled();

    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(onOpenChange).toHaveBeenCalledOnce();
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

  it("sends no search for what was typed just before it closed", async () => {
    const { rerender } = await openDialog();
    vi.useFakeTimers();
    search("s");

    rerender(dialog(false));
    act(() => vi.advanceTimersByTime(1000));

    expect(mockSearchUsers).not.toHaveBeenCalled();
  });

  it("shows the spinner, not the member list asked for before the close, while it reloads", async () => {
    const first = Promise.withResolvers<unknown>();
    const second = Promise.withResolvers<unknown>();
    mockReadMembers.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const { rerender } = renderWithMessages(dialog(true));
    await waitFor(() => expect(mockReadMembers).toHaveBeenCalledTimes(1));

    rerender(dialog(false));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    rerender(dialog(true));
    await waitFor(() => expect(mockReadMembers).toHaveBeenCalledTimes(2));
    await act(async () =>
      first.resolve(loaded(member("gm-1", owner, "OWNER"), member("gm-2", erin, "EDITOR"))),
    );

    expect(screen.queryByText("Erin Editor")).not.toBeInTheDocument();
    expect(screen.queryByPlaceholderText("Search users…")).not.toBeInTheDocument();

    await act(async () => second.resolve(loaded(member("gm-1", owner, "OWNER"))));
    expect(await screen.findByText("No editors yet")).toBeInTheDocument();
  });

  it("shows the spinner, not the old list, when it reopens during the closing animation", async () => {
    const { rerender } = await openDialog();
    const reload = Promise.withResolvers<unknown>();
    mockReadMembers.mockReturnValueOnce(reload.promise);

    const exitAnimation = Promise.withResolvers<void>();
    Element.prototype.getAnimations = () =>
      [{ finished: exitAnimation.promise }] as unknown as Animation[];

    rerender(dialog(false));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    rerender(dialog(true));

    await waitFor(() => expect(mockReadMembers).toHaveBeenCalledTimes(2));
    expect(screen.queryByText("Erin Editor")).not.toBeInTheDocument();
    expect(screen.queryByPlaceholderText("Search users…")).not.toBeInTheDocument();

    await act(async () => reload.resolve(loaded(member("gm-1", owner, "OWNER"))));
    expect(await screen.findByText("No editors yet")).toBeInTheDocument();
  });

  describe("when the members cannot be loaded", () => {
    async function openFailedDialog() {
      renderWithMessages(dialog(true));
      return screen.findByRole("button", { name: "Try again" });
    }

    it.each(["failed", "notFound"])("shows the error, not an empty list: %s", async (kind) => {
      mockReadMembers.mockResolvedValueOnce({ kind });

      await openFailedDialog();

      expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong");
      expect(screen.queryByText("No editors yet")).not.toBeInTheDocument();
      expect(screen.queryByPlaceholderText("Search users…")).not.toBeInTheDocument();
    });

    it("asks the person to sign in when that is why the list did not load", async () => {
      mockReadMembers.mockResolvedValueOnce({ kind: "signIn" });

      await openFailedDialog();

      expect(screen.getByRole("alert")).toHaveTextContent("Sign in, then try again.");
    });

    it("loads the list on a retry, and moves the focus to the title", async () => {
      mockReadMembers.mockResolvedValueOnce({ kind: "failed" });
      const retry = await openFailedDialog();
      retry.focus();

      fireEvent.click(retry);

      expect(await screen.findByText("Erin Editor")).toBeInTheDocument();
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      expect(screen.getByRole("heading", { name: "Manage Editors" })).toHaveFocus();
    });

    it("keeps the error when the retry fails too", async () => {
      mockReadMembers.mockResolvedValue({ kind: "failed" });
      const retry = await openFailedDialog();

      fireEvent.click(retry);
      expect(retry).toHaveAttribute("aria-busy", "true");

      await waitFor(() => expect(mockReadMembers).toHaveBeenCalledTimes(2));
      await waitFor(() =>
        expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong"),
      );
      expect(screen.queryByText("No editors yet")).not.toBeInTheDocument();
    });

    it("shows the error, not the old list, when it cannot be read after a refusal", async () => {
      mockTransfer.mockResolvedValue(refused);
      await openDialog();
      mockReadMembers.mockResolvedValueOnce({ kind: "failed" });

      await confirm("Transfer Ownership");

      expect(await screen.findByText("Something went wrong")).toBeInTheDocument();
      expect(screen.queryByText("Erin Editor")).not.toBeInTheDocument();
    });

    it("starts over when it opens again", async () => {
      mockReadMembers.mockResolvedValueOnce({ kind: "failed" });
      const { rerender } = renderWithMessages(dialog(true));
      await screen.findByRole("button", { name: "Try again" });

      rerender(dialog(false));
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      const reload = Promise.withResolvers<unknown>();
      mockReadMembers.mockReturnValueOnce(reload.promise);
      rerender(dialog(true));

      expect(await screen.findByRole("dialog")).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();

      await act(async () => reload.resolve(loaded(member("gm-2", erin, "EDITOR"))));
      expect(await screen.findByText("Erin Editor")).toBeInTheDocument();
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });
  });

  describe("with a hidden editor", () => {
    beforeEach(() => {
      mockReadMembers.mockResolvedValue(
        loaded(member("gm-1", owner, "OWNER"), member("gm-2", erin, "EDITOR"), hiddenEditor),
      );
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

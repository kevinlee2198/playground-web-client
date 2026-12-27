import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { type ComponentProps, type ReactNode, useImperativeHandle } from "react";
import { stubEndOfListInView } from "../../helpers/intersection-observer";
import { renderWithMessages } from "../../helpers/render-with-messages";
import { ChatRoomRole } from "@/graphql/enums.generated";
import type { ChatRoomMemberRowFragment } from "@/components/chat/member-list-panel.generated";
import type { ChatRoom } from "@/app/api/read/chat-room/read-chat-room";

const {
  mockAddMember,
  mockAddToast,
  mockReadAgain,
  mockUpdateMemberRole,
  mockLeaveChat,
  mockOnLeft,
} = vi.hoisted(() => ({
  mockAddMember: vi.fn(),
  mockAddToast: vi.fn(),
  mockReadAgain: vi.fn(),
  mockUpdateMemberRole: vi.fn(),
  mockLeaveChat: vi.fn(),
  mockOnLeft: vi.fn(),
}));

vi.mock("@/app/[locale]/chat/actions", () => ({
  addMember: mockAddMember,
  removeMember: vi.fn(),
  updateMemberRole: mockUpdateMemberRole,
  leaveChat: mockLeaveChat,
}));
vi.mock("@/components/ui/toast", () => ({ toast: { add: mockAddToast } }));
vi.mock("@/components/ui/scroll-area", () => ({
  ScrollArea: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock("next/dynamic", () => ({
  default: () =>
    function Selector({ handleRef, chosen, onChosenChange }: ComponentProps<typeof MutualFollowSelector>) {
      useImperativeHandle(handleRef, () => ({ readAgain: mockReadAgain }));
      return ["9", "10", "11"].map((id) => (
        <button
          key={id}
          aria-pressed={chosen.some((person) => person.id === id)}
          onClick={() => onChosenChange([...chosen, { id, displayName: `User ${id}` }])}
        >
          Choose User {id}
        </button>
      ));
    },
}));

import type { ListedMember, MembersChange, OpenChatRoom } from "@/components/chat/chat-members";
import { MemberListPanel } from "@/components/chat/member-list-panel";
import type { MutualFollowSelector } from "@/components/chat/mutual-follow-selector";
import { RemoveMemberDialog } from "@/components/chat/remove-member-dialog";

type ChatAnswers = Pick<ChatRoom, "canAddMember" | "canLeave">;
type RowAnswers = Pick<ChatRoomMemberRowFragment, "canRemove" | "canChangeRole">;

const allTrue: ChatAnswers = { canAddMember: true, canLeave: true };
const allFalse: ChatAnswers = { canAddMember: false, canLeave: false };
const rowTrue: RowAnswers = { canRemove: true, canChangeRole: true };
const rowFalse: RowAnswers = { canRemove: false, canChangeRole: false };

function member(id: string, role: ChatRoomRole, answers?: RowAnswers): { node: ListedMember } {
  return {
    node: {
      id: `m${id}`,
      role,
      joinedDate: "2025-01-01T00:00:00Z",
      user: { id, displayName: `User ${id}` },
      ...answers,
    },
  };
}

function rowOf(name: string) {
  return within(screen.getByText(name).closest<HTMLElement>("[id*='-m']")!);
}

function buttonsOf(name: string) {
  return rowOf(name).queryAllByRole("button").map((button) => button.textContent);
}

function renderPanel(
  answers: ChatAnswers,
  viewerRole: ChatRoomRole,
  members = [
    member("1", viewerRole, rowFalse),
    member("2", ChatRoomRole.MEMBER, rowTrue),
    member("3", ChatRoomRole.ADMIN, rowTrue),
  ],
  onMembersChange = vi.fn<(change: MembersChange) => void>(),
) {
  renderWithMessages(
    <MemberListPanel
      open
      onOpenChange={vi.fn()}
      roomId="room1"
      members={{ edges: members, pageInfo: { hasNextPage: false, endCursor: null } }}
      readMoreMembers={vi.fn()}
      currentUserId="1"
      isDirectMessage={false}
      {...answers}
      onMembersChange={onMembersChange}
      onLeft={mockOnLeft}
    />,
  );
  return onMembersChange;
}

function rolesAfter(onMembersChange: ReturnType<typeof renderPanel>) {
  const [change] = onMembersChange.mock.calls[0];
  const before = [member("1", ChatRoomRole.OWNER), member("2", ChatRoomRole.MEMBER), member("3", ChatRoomRole.ADMIN)];
  return change(before).map(({ node }) => node.role);
}

afterEach(() => {
  cleanup();
  mockOnLeft.mockClear();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it("says on which of the reader's days a member joined", () => {
  vi.stubEnv("TZ", "America/New_York");
  renderPanel(allFalse, ChatRoomRole.OWNER, [member("1", ChatRoomRole.OWNER)]);
  expect(screen.getByText("Joined Dec 31, 2024")).toBeInTheDocument();
});

describe("MemberListPanel buttons", () => {
  it("names each member's role", () => {
    renderPanel(allFalse, ChatRoomRole.OWNER);
    expect(screen.getByText("Owner")).toBeInTheDocument();
    expect(screen.getByText("Admin")).toBeInTheDocument();
    expect(screen.getByText("Member")).toBeInTheDocument();
  });

  it("shows no role badge for a role it does not know", () => {
    renderPanel(allFalse, ChatRoomRole.OWNER, [member("1", ChatRoomRole.OWNER), member("2", "GUEST" as ChatRoomRole)]);
    expect(screen.getByText("User 2")).toBeInTheDocument();
    expect(screen.queryByText(/GUEST/)).not.toBeInTheDocument();
    expect(document.querySelectorAll('[data-slot="badge"]')).toHaveLength(1);
  });

  it("hides Leave and Add for a managed room", () => {
    renderPanel(allFalse, ChatRoomRole.MEMBER);
    expect(screen.queryByText("Leave Chat")).toBeNull();
    expect(screen.queryByText("Add Member")).toBeNull();
  });

  it("shows Leave and Add from flags", () => {
    renderPanel(allTrue, ChatRoomRole.MEMBER);
    expect(screen.getByText("Leave Chat")).toBeTruthy();
    expect(screen.getByText("Add Member")).toBeTruthy();
  });

  it("hides role controls when the server says no even for the owner", () => {
    const answers = { ...rowTrue, canChangeRole: false };
    renderPanel(allTrue, ChatRoomRole.OWNER, [
      member("1", ChatRoomRole.OWNER, rowFalse),
      member("2", ChatRoomRole.MEMBER, answers),
      member("3", ChatRoomRole.ADMIN, answers),
    ]);
    expect(buttonsOf("User 2")).toEqual(["Remove"]);
    expect(buttonsOf("User 3")).toEqual(["Remove"]);
  });

  it("hides the remove button when the server says no even for the owner", () => {
    renderPanel(allTrue, ChatRoomRole.OWNER, [
      member("1", ChatRoomRole.OWNER, rowFalse),
      member("2", ChatRoomRole.MEMBER, { ...rowTrue, canRemove: false }),
    ]);
    expect(buttonsOf("User 2")).toEqual(["Promote to Admin"]);
  });

  it("shows an admin who is not among the loaded members the buttons of each row", () => {
    renderPanel(allTrue, ChatRoomRole.ADMIN, [
      member("2", ChatRoomRole.MEMBER, { canRemove: true, canChangeRole: false }),
      member("3", ChatRoomRole.ADMIN, rowFalse),
    ]);
    expect(screen.getByRole("button", { name: "Add Member" })).toBeInTheDocument();
    expect(buttonsOf("User 2")).toEqual(["Remove"]);
    expect(buttonsOf("User 3")).toEqual([]);
  });

  it("goes by the member's role only for which change is offered", () => {
    renderPanel(allTrue, ChatRoomRole.OWNER);
    expect(buttonsOf("User 2")).toEqual(["Promote to Admin", "Remove"]);
    expect(buttonsOf("User 3")).toEqual(["Demote to Member", "Transfer Ownership", "Remove"]);
  });

  it("shows a member the server has not been asked about without buttons", () => {
    renderPanel(allTrue, ChatRoomRole.OWNER, [member("2", ChatRoomRole.MEMBER)]);
    expect(buttonsOf("User 2")).toEqual([]);
  });

  it("reports the changed members after transferring ownership", async () => {
    mockUpdateMemberRole.mockResolvedValueOnce({ success: true });
    const onMembersChange = renderPanel(allTrue, ChatRoomRole.OWNER);
    fireEvent.click(screen.getByText("Transfer Ownership"));
    const buttons = await screen.findAllByText("Transfer Ownership");
    fireEvent.click(buttons[buttons.length - 1]);
    await waitFor(() => expect(onMembersChange).toHaveBeenCalledTimes(1));
    expect(rolesAfter(onMembersChange)).toEqual(["MEMBER", "MEMBER", "OWNER"]);
  });

  it("reports the changed members after a promote", async () => {
    mockUpdateMemberRole.mockResolvedValueOnce({ success: true });
    const onMembersChange = renderPanel(allTrue, ChatRoomRole.OWNER);
    fireEvent.click(screen.getByText("Promote to Admin"));
    await waitFor(() => expect(onMembersChange).toHaveBeenCalledTimes(1));
    expect(rolesAfter(onMembersChange)).toEqual(["OWNER", "ADMIN", "ADMIN"]);
  });

  it("tells the page when the viewer has left the chat", async () => {
    mockLeaveChat.mockResolvedValueOnce({ success: true });
    renderPanel(allTrue, ChatRoomRole.MEMBER);
    fireEvent.click(screen.getByText("Leave Chat"));
    const buttons = await screen.findAllByText("Leave Chat");
    fireEvent.click(buttons[buttons.length - 1]);
    await waitFor(() => expect(mockOnLeft).toHaveBeenCalledTimes(1));
  });

  it("shows the managed-room message on ManagedChatRoomError", async () => {
    mockLeaveChat.mockResolvedValueOnce({
      success: false,
      errorType: "ManagedChatRoomError",
      message: "x",
    });
    renderPanel(allTrue, ChatRoomRole.MEMBER);
    fireEvent.click(screen.getByText("Leave Chat"));
    const buttons = await screen.findAllByText("Leave Chat");
    fireEvent.click(buttons[buttons.length - 1]);
    await waitFor(() =>
      expect(mockAddToast).toHaveBeenCalledWith(
        expect.objectContaining({ title: "Members of this chat are managed by its league or group.", type: "error" }),
      ),
    );
    expect(mockOnLeft).not.toHaveBeenCalled();
  });
});

it("keeps the keyboard where the next members begin when Try again goes away", async () => {
  stubEndOfListInView();
  const panel = (open: boolean, members: OpenChatRoom["members"]) => (
    <MemberListPanel
      open={open}
      onOpenChange={vi.fn()}
      roomId="room1"
      members={members}
      readMoreMembers={async () => ({ kind: "failed" })}
      currentUserId="1"
      isDirectMessage={false}
      {...allFalse}
      onMembersChange={vi.fn()}
      onLeft={mockOnLeft}
    />
  );
  const firstPage = {
    edges: [member("1", ChatRoomRole.MEMBER), member("2", ChatRoomRole.MEMBER)],
    pageInfo: { hasNextPage: true, endCursor: "a" },
  };
  const everybody = {
    edges: [...firstPage.edges, member("3", ChatRoomRole.MEMBER)],
    pageInfo: { hasNextPage: false, endCursor: null },
  };
  const { rerender } = renderWithMessages(panel(false, firstPage));
  rerender(panel(true, firstPage));
  const retry = await screen.findByRole("button", { name: "Try again" });
  retry.focus();

  rerender(panel(true, everybody));

  expect(retry).not.toBeInTheDocument();
  expect(document.activeElement).toHaveTextContent(/^User 2/);
});

it.each(["Close", "Cancel"])(
  "forgets who was chosen when Add Member is closed with %s",
  async (closeButton) => {
    renderPanel(allTrue, ChatRoomRole.OWNER);
    fireEvent.click(screen.getByRole("button", { name: "Add Member" }));
    const dialog = await screen.findByRole("dialog", { name: "Add Member" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Choose User 9" }));
    expect(within(dialog).getByRole("button", { name: "Add Member" })).toBeEnabled();

    fireEvent.click(within(dialog).getByRole("button", { name: closeButton }));
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "Add Member" }));

    const reopened = await screen.findByRole("dialog", { name: "Add Member" });
    expect(within(reopened).getByRole("button", { name: "Add Member" })).toBeDisabled();
  },
);

describe("when somebody could not be added", () => {
  const refusal = {
    success: false,
    errorType: "MutualFollowRequiredError",
    message: "The server's text",
  };

  async function addBoth(answerFor10: object, answerFor9: () => Promise<object> = async () => refusal) {
    mockAddToast.mockClear();
    mockReadAgain.mockClear();
    mockAddMember.mockImplementation(async (_roomId: string, userId: string) =>
      userId === "10" ? answerFor10 : answerFor9(),
    );
    const onMembersChange = renderPanel(allTrue, ChatRoomRole.OWNER);
    fireEvent.click(screen.getByRole("button", { name: "Add Member" }));
    const dialog = await screen.findByRole("dialog", { name: "Add Member" });
    const choose = (id: string) => within(dialog).getByRole("button", { name: `Choose User ${id}` });
    fireEvent.click(choose("9"));
    fireEvent.click(choose("10"));
    const add = within(dialog).getByRole("button", { name: "Add Member" });
    fireEvent.click(add);
    await waitFor(() => expect(mockAddToast).toHaveBeenCalledOnce());
    await waitFor(() => expect(add).toBeEnabled());
    return { onMembersChange, choose };
  }

  it("gives the shared sentence and reads the people again when nobody was", async () => {
    const { onMembersChange } = await addBoth(refusal);

    expect(mockAddToast).toHaveBeenCalledWith({
      title: "That's no longer possible. This page now shows the latest.",
      type: "error",
    });
    expect(mockReadAgain).toHaveBeenCalledOnce();
    expect(onMembersChange).not.toHaveBeenCalled();
  });

  it("names who was left out, and shows and unticks who was added", async () => {
    const added = member("10", ChatRoomRole.MEMBER).node;
    const { onMembersChange, choose } = await addBoth({ success: true, member: added });

    expect(mockAddToast).toHaveBeenCalledWith({ title: "Not added: User 9", type: "error" });
    expect(mockReadAgain).toHaveBeenCalledOnce();
    expect(onMembersChange.mock.calls[0][0]([])).toEqual([{ node: added }]);
    expect(choose("10")).toHaveAttribute("aria-pressed", "false");
    expect(choose("9")).toHaveAttribute("aria-pressed", "true");
  });

  it("shows who was added when no answer came for somebody else", async () => {
    const added = member("10", ChatRoomRole.MEMBER).node;
    const { onMembersChange, choose } = await addBoth({ success: true, member: added }, () =>
      Promise.reject(new Error("offline")),
    );

    expect(mockAddToast).toHaveBeenCalledWith({ title: "Not added: User 9", type: "error" });
    expect(mockReadAgain).not.toHaveBeenCalled();
    expect(onMembersChange.mock.calls[0][0]([])).toEqual([{ node: added }]);
    expect(choose("10")).toHaveAttribute("aria-pressed", "false");
    expect(choose("9")).toHaveAttribute("aria-pressed", "true");
  });

  it("keeps somebody who was ticked while the others were being added", async () => {
    const added = member("10", ChatRoomRole.MEMBER).node;
    const { choose } = await addBoth({ success: true, member: added }, async () => {
      fireEvent.click(screen.getByRole("button", { name: "Choose User 11" }));
      return refusal;
    });

    expect(choose("11")).toHaveAttribute("aria-pressed", "true");
  });
});

it("RemoveMemberDialog confirms with the same word as the button that opened it", () => {
  const onConfirm = vi.fn();
  renderWithMessages(
    <RemoveMemberDialog
      open
      onOpenChange={vi.fn()}
      memberName="Ada"
      onConfirm={onConfirm}
      isRemoving={false}
    />,
  );

  expect(screen.getByRole("alertdialog", { name: "Remove from Chat" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Remove" }));
  expect(onConfirm).toHaveBeenCalledTimes(1);
});

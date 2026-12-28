import { describe, it, expect, vi, afterEach } from "vitest";
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { type ComponentProps, type ReactNode, useImperativeHandle, useState } from "react";
import { stubEndOfListInView } from "../../helpers/intersection-observer";
import { pressOutsideDialog } from "../../helpers/press-outside";
import { renderWithMessages } from "../../helpers/render-with-messages";
import { ChatRoomRole } from "@/graphql/enums.generated";
import type { ChatRoomMemberRowFragment } from "@/components/chat/member-list-panel.generated";
import type { ChatRoom } from "@/app/api/read/chat-room/read-chat-room";

const mocks = vi.hoisted(() => ({
  addChatMembers: vi.fn(),
  removeMember: vi.fn(),
  changeMemberRole: vi.fn(),
  leaveChat: vi.fn(),
  addToast: vi.fn(),
  readPeopleAgain: vi.fn(),
  readChatAgain: vi.fn(),
  onLeft: vi.fn(),
}));

vi.mock("@/components/chat/actions", () => ({
  addChatMembers: mocks.addChatMembers,
  removeMember: mocks.removeMember,
  changeMemberRole: mocks.changeMemberRole,
  leaveChat: mocks.leaveChat,
}));
vi.mock("@/components/ui/toast", () => ({ toast: { add: mocks.addToast } }));
vi.mock("@/components/ui/scroll-area", () => ({
  ScrollArea: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock("next/dynamic", () => ({
  default: () =>
    function Selector({ handleRef, chosen, onChosenChange }: ComponentProps<typeof MutualFollowSelector>) {
      useImperativeHandle(handleRef, () => ({ readAgain: mocks.readPeopleAgain }));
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

import {
  type ListedMember,
  type OpenChatRoom,
  removeMemberOf,
} from "@/components/chat/chat-members";
import { useChange } from "@/hooks/use-change";
import { MemberListPanel } from "@/components/chat/member-list-panel";
import type { MutualFollowSelector } from "@/components/chat/mutual-follow-selector";
import { RemoveMemberDialog } from "@/components/chat/remove-member-dialog";

type ChatAnswers = Pick<ChatRoom, "canAddMember" | "canLeave">;
type RowAnswers = Pick<ChatRoomMemberRowFragment, "canRemove" | "canChangeRole">;

const allTrue: ChatAnswers = { canAddMember: true, canLeave: true };
const allFalse: ChatAnswers = { canAddMember: false, canLeave: false };
const rowTrue: RowAnswers = { canRemove: true, canChangeRole: true };
const rowFalse: RowAnswers = { canRemove: false, canChangeRole: false };

const worked = { kind: "worked", data: {} };
const refused = {
  kind: "refused",
  error: { __typename: "RefusedError", reference: "reference-1" },
};
const NO_LONGER_POSSIBLE = {
  title: "That's no longer possible. This page now shows the latest.",
  type: "error",
};
const SOMETHING_WENT_WRONG = { title: "Something went wrong. Try again.", type: "error" };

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
  return screen.getByText(name).closest<HTMLElement>("[id*='-m']")!;
}

function buttonsOf(name: string) {
  return within(rowOf(name)).queryAllByRole("button").map((button) => button.textContent);
}

function buttonOf(name: string, button: string) {
  return within(rowOf(name)).getByRole("button", { name: button });
}

function Panel({ first, ...answers }: ChatAnswers & { first: { node: ListedMember }[] }) {
  const [members, setMembers] = useState(first);
  const change = useChange();
  return (
    <>
      <button onClick={() => setMembers(removeMemberOf("3"))}>User 3 is gone</button>
      <MemberListPanel
        open
        onOpenChange={vi.fn()}
        roomId="room1"
        members={{ edges: members, pageInfo: { hasNextPage: false, endCursor: null } }}
        readMoreMembers={vi.fn()}
        currentUserId="1"
        isDirectMessage={false}
        {...answers}
        change={change}
        onMembersChange={setMembers}
        onLeft={mocks.onLeft}
        onReadAgain={mocks.readChatAgain}
      />
    </>
  );
}

function renderPanel(
  answers: ChatAnswers,
  viewerRole: ChatRoomRole,
  members = [
    member("1", viewerRole, rowFalse),
    member("2", ChatRoomRole.MEMBER, rowTrue),
    member("3", ChatRoomRole.ADMIN, rowTrue),
  ],
) {
  renderWithMessages(<Panel first={members} {...answers} />);
}

function press(button: HTMLElement) {
  button.focus();
  fireEvent.click(button);
}

async function answerQuestion(answer: string) {
  const question = await screen.findByRole("alertdialog");
  fireEvent.click(within(question).getByRole("button", { name: answer }));
}

async function removeUser(name: string) {
  press(buttonOf(name, "Remove"));
  await answerQuestion("Remove");
}

async function transferTo(name: string) {
  press(buttonOf(name, "Transfer Ownership"));
  await answerQuestion("Transfer Ownership");
}

async function leave() {
  press(screen.getByRole("button", { name: "Leave Chat" }));
  await answerQuestion("Leave Chat");
}

function questionClosed() {
  return waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
}

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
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

  it("shows no role badge and no change of role for a role it does not know", () => {
    renderPanel(allFalse, ChatRoomRole.OWNER, [
      member("1", ChatRoomRole.OWNER),
      member("2", "GUEST" as ChatRoomRole, rowTrue),
    ]);
    expect(screen.queryByText(/GUEST/)).not.toBeInTheDocument();
    expect(document.querySelectorAll('[data-slot="badge"]')).toHaveLength(1);
    expect(buttonsOf("User 2")).toEqual(["Remove"]);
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
});

describe("a change that worked shows on the screen, without a message", () => {
  it.each([
    {
      name: "User 2",
      button: "Promote to Admin",
      id: "2",
      role: ChatRoomRole.ADMIN,
      badge: "Admin",
      answers: { canRemove: false, canChangeRole: true },
      buttonsThen: ["Demote to Member", "Transfer Ownership"],
    },
    {
      name: "User 3",
      button: "Demote to Member",
      id: "3",
      role: ChatRoomRole.MEMBER,
      badge: "Member",
      answers: rowTrue,
      buttonsThen: ["Promote to Admin", "Remove"],
    },
  ])("$button", async ({ name, button, id, role, badge, answers, buttonsThen }) => {
    const answer = Promise.withResolvers<{ kind: string; data: { member: ListedMember } }>();
    mocks.changeMemberRole.mockReturnValueOnce(answer.promise);
    renderPanel(allTrue, ChatRoomRole.OWNER);
    await waitFor(() => expect(screen.getByRole("button", { name: "Leave Chat" })).toHaveFocus());
    const pressed = buttonOf(name, button);

    press(pressed);

    expect(pressed).toHaveAttribute("aria-disabled", "true");
    expect(pressed).toHaveFocus();
    const changed = member(id, role, answers).node;
    await act(async () => answer.resolve({ kind: "worked", data: { member: changed } }));

    expect(within(rowOf(name)).getByText(badge)).toBeInTheDocument();
    expect(buttonsOf(name)).toEqual(buttonsThen);
    expect(buttonOf(name, buttonsThen[0])).toHaveFocus();
    expect(mocks.changeMemberRole).toHaveBeenCalledExactlyOnceWith(null, {
      chatRoomId: "room1",
      userId: id,
      role,
    });
    expect(mocks.addToast).not.toHaveBeenCalled();
    expect(mocks.readChatAgain).not.toHaveBeenCalled();
  });

  it("Transfer Ownership, which takes the former owner's buttons away and reads the chat again", async () => {
    mocks.changeMemberRole.mockResolvedValueOnce(worked);
    renderPanel(allTrue, ChatRoomRole.OWNER);

    await transferTo("User 3");
    await questionClosed();

    expect(mocks.changeMemberRole).toHaveBeenCalledExactlyOnceWith(null, {
      chatRoomId: "room1",
      userId: "3",
      role: "OWNER",
    });
    expect(within(rowOf("User 3")).getByText("Owner")).toBeInTheDocument();
    expect(within(rowOf("User 1 (You)")).getByText("Member")).toBeInTheDocument();
    expect(buttonsOf("User 2")).toEqual([]);
    expect(buttonsOf("User 3")).toEqual([]);
    await waitFor(() => expect(screen.getByRole("group", { name: "User 3" })).toHaveFocus());
    expect(mocks.addToast).not.toHaveBeenCalled();
    expect(mocks.readChatAgain).toHaveBeenCalledOnce();
  });

  it("Leave Chat", async () => {
    mocks.leaveChat.mockResolvedValueOnce(worked);
    renderPanel(allTrue, ChatRoomRole.MEMBER);

    await leave();

    await waitFor(() => expect(mocks.onLeft).toHaveBeenCalledOnce());
    expect(mocks.leaveChat).toHaveBeenCalledExactlyOnceWith(null, "room1");
    expect(mocks.addToast).not.toHaveBeenCalled();
  });

  it("Remove, with the focus on the next row, else the one before, else the title", async () => {
    mocks.removeMember.mockResolvedValue(worked);
    renderPanel(allTrue, ChatRoomRole.OWNER, [
      member("1", ChatRoomRole.OWNER, rowFalse),
      member("2", ChatRoomRole.MEMBER, rowTrue),
      member("3", ChatRoomRole.MEMBER, rowTrue),
      member("4", ChatRoomRole.MEMBER, rowTrue),
    ]);

    await removeUser("User 3");
    await waitFor(() => expect(buttonOf("User 4", "Promote to Admin")).toHaveFocus());
    expect(screen.queryByText("User 3")).not.toBeInTheDocument();
    expect(mocks.removeMember).toHaveBeenCalledExactlyOnceWith(null, "room1", "3");

    await removeUser("User 4");
    await waitFor(() => expect(buttonOf("User 2", "Promote to Admin")).toHaveFocus());

    await removeUser("User 2");
    await waitFor(() => expect(screen.getByRole("heading", { name: "Members" })).toHaveFocus());
    expect(mocks.addToast).not.toHaveBeenCalled();
    expect(mocks.readChatAgain).not.toHaveBeenCalled();
  });

  it("Remove, whose live event took the row away before the answer came", async () => {
    const answer = Promise.withResolvers<typeof worked>();
    mocks.removeMember.mockReturnValueOnce(answer.promise);
    renderPanel(allTrue, ChatRoomRole.OWNER, [
      member("2", ChatRoomRole.MEMBER, rowTrue),
      member("3", ChatRoomRole.MEMBER, rowTrue),
      member("4", ChatRoomRole.MEMBER, rowTrue),
    ]);

    await removeUser("User 3");
    fireEvent.click(screen.getByText("User 3 is gone"));
    await act(async () => answer.resolve(worked));

    await waitFor(() => expect(buttonOf("User 4", "Promote to Admin")).toHaveFocus());
  });
});

const changes = [
  { change: "a removal", action: mocks.removeMember, send: () => removeUser("User 3") },
  { change: "a transfer", action: mocks.changeMemberRole, send: () => transferTo("User 3") },
  { change: "leaving", action: mocks.leaveChat, send: leave },
];

describe("a change that did not work", () => {
  it.each(changes)("$change that is refused closes the question and reads the chat again", async ({ action, send }) => {
    action.mockResolvedValueOnce(refused);
    renderPanel(allTrue, ChatRoomRole.OWNER);

    await send();

    await questionClosed();
    expect(mocks.addToast).toHaveBeenCalledExactlyOnceWith(NO_LONGER_POSSIBLE);
    expect(mocks.readChatAgain).toHaveBeenCalledOnce();
    expect(mocks.onLeft).not.toHaveBeenCalled();
    expect(within(rowOf("User 3")).getByText("Admin")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("heading", { name: "Members" })).toHaveFocus());
  });

  it.each(changes)("$change without an answer keeps the question, which works again", async ({ action, send }) => {
    const answer = Promise.withResolvers<never>();
    action.mockReturnValueOnce(answer.promise).mockResolvedValueOnce(worked);
    renderPanel(allTrue, ChatRoomRole.OWNER);

    await send();
    const question = screen.getByRole("alertdialog");
    const [, confirm] = within(question).getAllByRole("button");
    confirm.focus();
    expect(confirm).toHaveFocus();
    fireEvent.keyDown(question, { key: "Escape" });
    await act(async () => answer.reject(new Error("offline")));

    expect(question).toBeInTheDocument();
    expect(mocks.addToast).toHaveBeenCalledExactlyOnceWith(SOMETHING_WENT_WRONG);
    expect(mocks.readChatAgain).not.toHaveBeenCalled();

    fireEvent.click(confirm);
    await questionClosed();
    expect(action).toHaveBeenCalledTimes(2);
  });

  it("a promotion that is refused reads the chat again", async () => {
    mocks.changeMemberRole.mockResolvedValueOnce(refused);
    renderPanel(allTrue, ChatRoomRole.OWNER);

    await act(async () => press(buttonOf("User 2", "Promote to Admin")));

    expect(mocks.addToast).toHaveBeenCalledExactlyOnceWith(NO_LONGER_POSSIBLE);
    expect(mocks.readChatAgain).toHaveBeenCalledOnce();
    expect(within(rowOf("User 2")).getByText("Member")).toBeInTheDocument();
  });

  it("a removal that is cancelled gives the focus back to its button", async () => {
    renderPanel(allTrue, ChatRoomRole.OWNER);
    press(buttonOf("User 2", "Remove"));

    await answerQuestion("Cancel");

    await waitFor(() => expect(buttonOf("User 2", "Remove")).toHaveFocus());
    expect(mocks.removeMember).not.toHaveBeenCalled();
  });
});

it("puts the focus on the title when the row that had it leaves the list", async () => {
  renderPanel(allTrue, ChatRoomRole.OWNER);
  await waitFor(() => expect(screen.getByRole("button", { name: "Leave Chat" })).toHaveFocus());
  buttonOf("User 3", "Demote to Member").focus();

  fireEvent.click(screen.getByText("User 3 is gone"));

  expect(screen.getByRole("heading", { name: "Members" })).toHaveFocus();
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
      change={[false, vi.fn()]}
      onMembersChange={vi.fn()}
      onLeft={mocks.onLeft}
      onReadAgain={mocks.readChatAgain}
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

describe("adding people", () => {
  async function openAddDialog() {
    fireEvent.click(screen.getByRole("button", { name: "Add Member" }));
    return screen.findByRole("dialog", { name: "Add Member" });
  }

  function choose(id: string) {
    return screen.getByRole("button", { name: `Choose User ${id}` });
  }

  async function chooseTwo() {
    renderPanel(allTrue, ChatRoomRole.OWNER);
    const dialog = await openAddDialog();
    fireEvent.click(choose("9"));
    fireEvent.click(choose("10"));
    return { dialog, add: within(dialog).getByRole("button", { name: "Add Member" }) };
  }

  const bothAdded = {
    kind: "worked",
    data: {
      members: [
        member("9", ChatRoomRole.MEMBER, rowTrue).node,
        member("10", ChatRoomRole.MEMBER, rowTrue).node,
      ],
    },
  };

  it("keeps who was chosen after a press outside", async () => {
    await chooseTwo();

    pressOutsideDialog();

    expect(choose("9")).toHaveAttribute("aria-pressed", "true");
    expect(choose("10")).toHaveAttribute("aria-pressed", "true");
  });

  it.each(["Close", "Cancel"])("forgets who was chosen when it is closed with %s", async (closeButton) => {
    const { dialog } = await chooseTwo();

    fireEvent.click(within(dialog).getByRole("button", { name: closeButton }));
    await waitFor(() => expect(dialog).not.toBeInTheDocument());

    await openAddDialog();
    expect(choose("9")).toHaveAttribute("aria-pressed", "false");
  });

  it("sends one request for everybody and lists them with their buttons, without a message", async () => {
    mocks.addChatMembers.mockResolvedValueOnce(bothAdded);
    const { dialog, add } = await chooseTwo();

    fireEvent.click(add);

    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(mocks.addChatMembers).toHaveBeenCalledExactlyOnceWith(null, "room1", ["9", "10"]);
    expect(buttonsOf("User 9")).toEqual(["Promote to Admin", "Remove"]);
    expect(buttonsOf("User 10")).toEqual(["Promote to Admin", "Remove"]);
    expect(mocks.addToast).not.toHaveBeenCalled();
    expect(mocks.readChatAgain).not.toHaveBeenCalled();
    await openAddDialog();
    expect(choose("9")).toHaveAttribute("aria-pressed", "false");
    expect(choose("10")).toHaveAttribute("aria-pressed", "false");
  });

  it("keeps somebody who was ticked while the others were being added", async () => {
    const answer = Promise.withResolvers<typeof bothAdded>();
    mocks.addChatMembers.mockReturnValueOnce(answer.promise);
    const { dialog, add } = await chooseTwo();
    fireEvent.click(add);

    fireEvent.click(choose("11"));
    await act(async () => answer.resolve(bothAdded));

    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    await openAddDialog();
    expect(choose("9")).toHaveAttribute("aria-pressed", "false");
    expect(choose("11")).toHaveAttribute("aria-pressed", "true");
  });

  it("stays open until the answer is there", async () => {
    const answer = Promise.withResolvers<typeof bothAdded>();
    mocks.addChatMembers.mockReturnValueOnce(answer.promise);
    const { dialog, add } = await chooseTwo();
    fireEvent.click(add);
    await waitFor(() => expect(add).toHaveAttribute("aria-disabled", "true"));

    fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
    expect(choose("9")).toHaveAttribute("aria-pressed", "true");

    await act(async () => answer.resolve(bothAdded));
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
  });

  it("reads the people and the chat again when it is refused, and lists nobody", async () => {
    mocks.addChatMembers.mockResolvedValueOnce(refused);
    const { add } = await chooseTwo();

    await act(async () => fireEvent.click(add));

    expect(mocks.addToast).toHaveBeenCalledExactlyOnceWith(NO_LONGER_POSSIBLE);
    expect(mocks.readPeopleAgain).toHaveBeenCalledOnce();
    expect(mocks.readChatAgain).toHaveBeenCalledOnce();
    expect(screen.queryByText("User 9")).not.toBeInTheDocument();
    expect(choose("9")).toHaveAttribute("aria-pressed", "true");
  });

  it("closes for good when the viewer may no longer add anybody", async () => {
    const members = [member("1", ChatRoomRole.ADMIN, rowFalse)];
    const { rerender } = renderWithMessages(<Panel first={members} {...allTrue} />);
    const dialog = await openAddDialog();
    fireEvent.click(choose("9"));

    rerender(<Panel first={members} {...allTrue} canAddMember={false} />);

    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole("heading", { name: "Members" })).toHaveFocus());
    rerender(<Panel first={members} {...allTrue} />);
    expect(screen.queryByRole("dialog", { name: "Add Member" })).not.toBeInTheDocument();
    await openAddDialog();
    expect(choose("9")).toHaveAttribute("aria-pressed", "false");
  });

  it("keeps who was chosen when no answer came, and can be tried again", async () => {
    mocks.addChatMembers.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(bothAdded);
    const { dialog, add } = await chooseTwo();

    await act(async () => fireEvent.click(add));

    expect(mocks.addToast).toHaveBeenCalledExactlyOnceWith(SOMETHING_WENT_WRONG);
    expect(mocks.readPeopleAgain).not.toHaveBeenCalled();
    expect(mocks.readChatAgain).not.toHaveBeenCalled();
    expect(choose("9")).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(add);
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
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
      finalFocus={() => null}
    />,
  );

  expect(screen.getByRole("alertdialog", { name: "Remove from Chat" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Remove" }));
  expect(onConfirm).toHaveBeenCalledTimes(1);
});

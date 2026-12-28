import { act, cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { afterEach, expect, it, vi } from "vitest";
import type { UserSearchResultFragment } from "@/components/search/user-search-result.generated";
import { foundPeople } from "../../helpers/found-users";
import { pressOutsideDialog } from "../../helpers/press-outside";
import { renderWithMessages } from "../../helpers/render-with-messages";

const {
  readMutualFollows,
  readSearchUsers,
  createDirectMessage,
  createGroupChat,
  addToast,
  onRoomCreated,
} = vi.hoisted(() => ({
  readMutualFollows: vi.fn(),
  readSearchUsers: vi.fn(),
  createDirectMessage: vi.fn(),
  createGroupChat: vi.fn(),
  addToast: vi.fn(),
  onRoomCreated: vi.fn(),
}));

vi.mock("@/app/api/read/mutual-follows/read-mutual-follows", () => ({ readMutualFollows }));
vi.mock("@/app/api/read/search-users/read-search-users", () => ({ readSearchUsers }));
vi.mock("@/components/chat/actions", () => ({ createDirectMessage, createGroupChat }));
vi.mock("@/components/profile/actions", () => ({}));
vi.mock("@/components/ui/toast", () => ({ toast: { add: addToast, close: vi.fn() } }));

import { CreateChatRoomDialog } from "@/components/chat/create-chat-room-dialog";

const REFUSED = "That's no longer possible. This page now shows the latest.";
const FAILED = "Something went wrong. Try again.";
const refusal = {
  kind: "refused",
  error: { __typename: "RefusedError", reference: "reference-1" },
};
const room = { id: "room" };
const worked = { kind: "worked", data: { chatRoom: room } };

const anna = { id: "anna", displayName: "Anna Banks", username: "anna", profilePicture: null };
const ben = { id: "ben", displayName: "Ben Cole", username: "ben", profilePicture: null };
const cy = { id: "cy", displayName: "Cy Dunn", username: "cy", profilePicture: null };

function answerPages(...pages: (typeof anna)[][]) {
  readMutualFollows.mockImplementation(async ({ after }: { after?: string }) => {
    const index = Number(after ?? 0);
    const isLast = index === pages.length - 1;
    return {
      kind: "loaded",
      data: {
        edges: pages[index].map((node) => ({ node })),
        pageInfo: { hasNextPage: !isLast, endCursor: isLast ? null : String(index + 1) },
      },
    };
  });
}

function foundBen(canSendMessage: boolean) {
  return foundPeople({
    id: ben.id,
    username: ben.username,
    displayName: ben.displayName,
    firstName: null,
    lastName: null,
    viewerFollowsUser: true,
    userFollowsViewer: canSendMessage,
    viewerSentFollowRequest: null,
    canSendMessage,
  } satisfies UserSearchResultFragment);
}

function NewChat() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)}>Open</button>
      <CreateChatRoomDialog open={open} onOpenChange={setOpen} onRoomCreated={onRoomCreated} />
    </>
  );
}

function openDialog() {
  fireEvent.click(screen.getByRole("button", { name: "Open", hidden: true }));
}

function renderOpenDialog() {
  renderWithMessages(<NewChat />);
  openDialog();
}

async function choose(...names: string[]) {
  for (const name of names) {
    fireEvent.click(await screen.findByRole("checkbox", { name: new RegExp(name) }));
  }
}

function groupName() {
  return screen.getByRole("textbox", { name: "Group Name" });
}

function nameGroup(name: string) {
  fireEvent.change(groupName(), { target: { value: name } });
}

function createButton() {
  return screen.getByRole("button", { name: "Create" });
}

async function create() {
  await waitFor(() => expect(createButton()).toBeEnabled());
  fireEvent.click(createButton());
}

function chosenPerson(name: string) {
  return screen.queryByRole("button", { name: `Remove ${name}` });
}

async function expectSaidOnce(title: string) {
  await waitFor(() => expect(addToast).toHaveBeenCalledExactlyOnceWith({ title, type: "error" }));
}

async function expectClosed() {
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
}

function sentGroups() {
  return createGroupChat.mock.calls.map(([, input]) => input);
}

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

it("keeps the name and the people of a refused group chat, and reads the people again", async () => {
  answerPages([anna, ben]);
  createGroupChat.mockResolvedValue(refusal);
  renderOpenDialog();
  await choose("Anna Banks", "Ben Cole");
  nameGroup("Sunday");
  answerPages([anna, ben, cy]);

  await create();

  await expectSaidOnce(REFUSED);
  expect(await screen.findByRole("checkbox", { name: /Cy Dunn/ })).not.toBeChecked();
  expect(screen.getByRole("checkbox", { name: /Anna Banks/ })).toBeChecked();
  expect(screen.getByRole("checkbox", { name: /Ben Cole/ })).toBeChecked();
  expect(groupName()).toHaveValue("Sunday");
  await waitFor(() => expect(createButton()).toBeEnabled());
  expect(onRoomCreated).not.toHaveBeenCalled();
});

it("offers and keeps only who is still a mutual follow when a group chat is refused", async () => {
  answerPages([anna, ben, cy]);
  createGroupChat.mockResolvedValueOnce(refusal).mockResolvedValue(worked);
  renderOpenDialog();
  await choose("Anna Banks", "Ben Cole", "Cy Dunn");
  nameGroup("Sunday");
  answerPages([anna, cy]);

  await create();

  await waitFor(() => expect(chosenPerson("Ben Cole")).not.toBeInTheDocument());
  await expectSaidOnce(REFUSED);
  await waitFor(() => {
    expect(screen.queryByText("Ben Cole")).not.toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: /Anna Banks/ })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: /Cy Dunn/ })).toBeChecked();
  });

  await create();

  await expectClosed();
  expect(sentGroups().map(({ userIds }) => userIds)).toEqual([
    ["anna", "ben", "cy"],
    ["anna", "cy"],
  ]);
});

it("looks past the first page before it drops somebody", async () => {
  answerPages([anna, ben, cy]);
  createGroupChat.mockResolvedValue(refusal);
  renderOpenDialog();
  await choose("Anna Banks", "Ben Cole", "Cy Dunn");
  nameGroup("Sunday");
  answerPages([anna], [cy]);
  vi.stubGlobal("IntersectionObserver", class { observe() {} disconnect() {} });

  await create();

  await waitFor(() => expect(chosenPerson("Ben Cole")).not.toBeInTheDocument());
  expect(chosenPerson("Anna Banks")).toBeInTheDocument();
  expect(chosenPerson("Cy Dunn")).toBeInTheDocument();
});

it("drops nobody when the people could not be read again", async () => {
  answerPages([anna, ben]);
  createGroupChat.mockResolvedValue(refusal);
  renderOpenDialog();
  await choose("Anna Banks", "Ben Cole");
  nameGroup("Sunday");
  readMutualFollows.mockResolvedValue({ kind: "failed" });

  await create();

  expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong");
  expect(chosenPerson("Anna Banks")).toBeInTheDocument();
  expect(chosenPerson("Ben Cole")).toBeInTheDocument();
});

it("reads the people found by the search again when a direct chat is refused", async () => {
  answerPages([anna, ben]);
  readSearchUsers.mockResolvedValue(foundBen(true));
  createDirectMessage.mockResolvedValue(refusal);
  renderOpenDialog();
  const searchBox = await screen.findByRole("textbox", { name: "Search people…" });
  fireEvent.change(searchBox, { target: { value: "ben" } });
  await waitFor(() => expect(screen.getAllByRole("checkbox")).toHaveLength(1));
  await choose("Ben Cole");
  answerPages([anna]);
  readSearchUsers.mockResolvedValue(foundBen(false));

  await create();

  expect(await screen.findByRole("button", { name: /ollow Ben Cole/ })).toBeInTheDocument();
  await waitFor(() => expect(chosenPerson("Ben Cole")).not.toBeInTheDocument());
  expect(searchBox).toHaveValue("ben");
  await expectSaidOnce(REFUSED);
});

async function createUnanswered() {
  answerPages([anna, ben, cy]);
  createGroupChat.mockRejectedValueOnce(new Error("Failed to fetch")).mockResolvedValue(worked);
  renderOpenDialog();
  await choose("Anna Banks", "Ben Cole");
  nameGroup("Sunday");
  await create();
  await expectSaidOnce(FAILED);
}

it("stays open and usable without an answer, and sends the unchanged group with the same id", async () => {
  await createUnanswered();
  expect(readMutualFollows).toHaveBeenCalledOnce();
  expect(groupName()).toHaveValue("Sunday");
  await choose("Anna Banks");
  await waitFor(() => expect(chosenPerson("Anna Banks")).not.toBeInTheDocument());
  await choose("Anna Banks");
  nameGroup(" Sunday ");
  await create();

  await expectClosed();
  const [first, second] = sentGroups();
  expect(first).toEqual({
    requestId: expect.any(String),
    name: "Sunday",
    userIds: ["anna", "ben"],
  });
  expect(second).toEqual({ ...first, userIds: ["ben", "anna"] });
  expect(onRoomCreated).toHaveBeenCalledExactlyOnceWith(room);
  expect(addToast).toHaveBeenCalledOnce();
});

it.each([
  { what: "name", change: async () => nameGroup("Monday"), sent: { name: "Monday" } },
  {
    what: "people",
    change: () => choose("Cy Dunn"),
    sent: { userIds: ["anna", "ben", "cy"] },
  },
])("sends a group with another id once its $what changed", async ({ change, sent }) => {
  await createUnanswered();
  await change();
  await create();

  await expectClosed();
  const [first, second] = sentGroups();
  expect(second).toEqual({ ...first, ...sent, requestId: expect.any(String) });
  expect(second.requestId).not.toBe(first.requestId);
});

it("sends another id after it was cancelled without an answer and opened again", async () => {
  answerPages([anna, ben]);
  createGroupChat.mockResolvedValueOnce({ kind: "failed" }).mockResolvedValue(worked);
  renderOpenDialog();
  await choose("Anna Banks", "Ben Cole");
  nameGroup("Sunday");
  await create();
  const cancel = screen.getByRole("button", { name: "Cancel" });
  await expectSaidOnce(FAILED);
  await waitFor(() => expect(cancel).toBeEnabled());
  fireEvent.click(cancel);
  await expectClosed();

  openDialog();
  await choose("Anna Banks", "Ben Cole");
  expect(groupName()).toHaveValue("");
  nameGroup("Sunday");
  await create();
  await expectClosed();

  const [first, second] = sentGroups();
  expect(second.requestId).not.toBe(first.requestId);
});

it("keeps the people and the name after a press outside", async () => {
  answerPages([anna, ben]);
  renderOpenDialog();
  await choose("Anna Banks", "Ben Cole");
  nameGroup("Sunday");

  pressOutsideDialog();

  expect(groupName()).toHaveValue("Sunday");
  expect(chosenPerson("Anna Banks")).toBeInTheDocument();
  expect(chosenPerson("Ben Cole")).toBeInTheDocument();
});

it("starts empty and with another id when it is opened again", async () => {
  answerPages([anna, ben]);
  createGroupChat.mockResolvedValue(worked);
  renderOpenDialog();
  await choose("Anna Banks", "Ben Cole");
  nameGroup("Sunday");
  await create();
  await expectClosed();

  openDialog();
  expect(await screen.findByRole("checkbox", { name: /Anna Banks/ })).not.toBeChecked();
  await choose("Anna Banks", "Ben Cole");
  expect(groupName()).toHaveValue("");
  nameGroup("Sunday");
  await create();
  await expectClosed();

  const [first, second] = sentGroups();
  expect(second.requestId).not.toBe(first.requestId);
});

it("asks at the field for the name of a group chat", async () => {
  answerPages([anna, ben]);
  renderOpenDialog();
  await choose("Anna Banks", "Ben Cole");
  nameGroup("  ");

  await create();

  expect(groupName()).toBeInvalid();
  expect(groupName()).toHaveAccessibleDescription("Group name is required");
  expect(groupName()).toHaveFocus();
  expect(createGroupChat).not.toHaveBeenCalled();
  expect(addToast).not.toHaveBeenCalled();

  nameGroup("Sunday");
  expect(groupName()).toBeValid();
  expect(screen.queryByText("Group name is required")).not.toBeInTheDocument();
});

it("stays open while the chat is being created", async () => {
  answerPages([anna]);
  const answer = Promise.withResolvers<typeof worked>();
  createDirectMessage.mockReturnValue(answer.promise);
  renderOpenDialog();
  await choose("Anna Banks");
  createButton().focus();
  await create();
  await waitFor(() => expect(createButton()).toHaveAttribute("aria-disabled", "true"));

  fireEvent.click(screen.getByRole("button", { name: "Close" }));
  expect(screen.getByRole("dialog")).toBeInTheDocument();
  expect(createButton()).toHaveFocus();

  await act(async () => answer.resolve(worked));
  await expectClosed();
  expect(onRoomCreated).toHaveBeenCalledExactlyOnceWith(room);
});

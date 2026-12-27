import { act, cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { UserSearchResultFragment } from "@/components/search/user-search-result.generated";
import { foundPeople } from "../../helpers/found-users";
import { renderWithMessages } from "../../helpers/render-with-messages";

const { readMutualFollows, readSearchUsers, createDirectMessage, createGroupChat, addToast } =
  vi.hoisted(() => ({
    readMutualFollows: vi.fn(),
    readSearchUsers: vi.fn(),
    createDirectMessage: vi.fn(),
    createGroupChat: vi.fn(),
    addToast: vi.fn(),
  }));

vi.mock("@/app/api/read/mutual-follows/read-mutual-follows", () => ({ readMutualFollows }));
vi.mock("@/app/api/read/search-users/read-search-users", () => ({ readSearchUsers }));
vi.mock("@/app/[locale]/chat/actions", () => ({ createDirectMessage, createGroupChat }));
vi.mock("@/app/[locale]/user/[username]/actions", () => ({ followUser: vi.fn(), unfollowUser: vi.fn() }));
vi.mock("@/components/profile/follow-request-actions", () => ({ cancelFollowRequest: vi.fn() }));
vi.mock("@/components/ui/toast", () => ({ toast: { add: addToast, close: vi.fn() } }));

import { CreateChatRoomDialog } from "@/components/chat/create-chat-room-dialog";

const REFUSED = "That's no longer possible. This page now shows the latest.";
const FAILED = "Something went wrong. Try again.";
const refusal = {
  success: false,
  errorType: "MutualFollowRequiredError",
  message: "Both users must follow each other",
};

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

function foundBen(userFollowsViewer: boolean) {
  return foundPeople({
    id: ben.id,
    username: ben.username,
    displayName: ben.displayName,
    firstName: null,
    lastName: null,
    viewerFollowsUser: true,
    userFollowsViewer,
    viewerSentFollowRequest: null,
  } satisfies UserSearchResultFragment);
}

function openDialog() {
  const onOpenChange = vi.fn();
  renderWithMessages(
    <CreateChatRoomDialog open onOpenChange={onOpenChange} onRoomCreated={vi.fn()} />,
  );
  return onOpenChange;
}

async function choose(...names: string[]) {
  for (const name of names) {
    fireEvent.click(await screen.findByRole("checkbox", { name: new RegExp(name) }));
  }
}

function nameGroup(name: string) {
  fireEvent.change(screen.getByRole("textbox", { name: "Group Name" }), { target: { value: name } });
}

function create() {
  fireEvent.click(screen.getByRole("button", { name: "Create" }));
}

function chosenPerson(name: string) {
  return screen.queryByRole("button", { name: `Remove ${name}` });
}

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

it("offers and keeps only who is still a mutual follow when a group chat is refused", async () => {
  answerPages([anna, ben, cy]);
  createGroupChat.mockResolvedValue(refusal);
  openDialog();
  await choose("Anna Banks", "Ben Cole", "Cy Dunn");
  nameGroup("Sunday");
  answerPages([anna, cy]);

  create();

  await waitFor(() => expect(chosenPerson("Ben Cole")).not.toBeInTheDocument());
  expect(addToast).toHaveBeenCalledExactlyOnceWith({ title: REFUSED, type: "error" });
  expect(await screen.findByRole("checkbox", { name: /Anna Banks/ })).toBeChecked();
  expect(screen.getByRole("checkbox", { name: /Cy Dunn/ })).toBeChecked();
  expect(screen.queryByText("Ben Cole")).not.toBeInTheDocument();
  expect(screen.getByRole("textbox", { name: "Group Name" })).toHaveValue("Sunday");

  createGroupChat.mockResolvedValue({ success: true, chatRoom: { id: "room" } });
  await waitFor(() => expect(screen.getByRole("button", { name: "Create" })).toBeEnabled());
  create();

  await waitFor(() => expect(createGroupChat).toHaveBeenLastCalledWith("Sunday", ["anna", "cy"]));
});

it("looks past the first page before it drops somebody", async () => {
  answerPages([anna, ben, cy]);
  createGroupChat.mockResolvedValue(refusal);
  openDialog();
  await choose("Anna Banks", "Ben Cole", "Cy Dunn");
  nameGroup("Sunday");
  answerPages([anna], [cy]);
  vi.stubGlobal("IntersectionObserver", class { observe() {} disconnect() {} });

  create();

  await waitFor(() => expect(chosenPerson("Ben Cole")).not.toBeInTheDocument());
  expect(chosenPerson("Anna Banks")).toBeInTheDocument();
  expect(chosenPerson("Cy Dunn")).toBeInTheDocument();
});

it("drops nobody when the people could not be read again", async () => {
  answerPages([anna, ben]);
  createGroupChat.mockResolvedValue(refusal);
  openDialog();
  await choose("Anna Banks", "Ben Cole");
  nameGroup("Sunday");
  readMutualFollows.mockResolvedValue({ kind: "failed" });

  create();

  expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong");
  expect(chosenPerson("Anna Banks")).toBeInTheDocument();
  expect(chosenPerson("Ben Cole")).toBeInTheDocument();
});

it("reads the people found by the search again when a direct chat is refused", async () => {
  answerPages([anna, ben]);
  readSearchUsers.mockResolvedValue(foundBen(true));
  createDirectMessage.mockResolvedValue(refusal);
  openDialog();
  const searchBox = await screen.findByRole("textbox", { name: "Search people…" });
  fireEvent.change(searchBox, { target: { value: "ben" } });
  await waitFor(() => expect(screen.getAllByRole("checkbox")).toHaveLength(1));
  await choose("Ben Cole");
  answerPages([anna]);
  readSearchUsers.mockResolvedValue(foundBen(false));

  create();

  expect(await screen.findByRole("button", { name: /ollow Ben Cole/ })).toBeInTheDocument();
  await waitFor(() => expect(chosenPerson("Ben Cole")).not.toBeInTheDocument());
  expect(searchBox).toHaveValue("ben");
  expect(addToast).toHaveBeenCalledExactlyOnceWith({ title: REFUSED, type: "error" });
});

it("never shows the server's text when it failed, and reads nothing again", async () => {
  answerPages([anna]);
  createDirectMessage.mockResolvedValue({
    success: false,
    errorType: "GRAPHQL_ERROR",
    message: "The server's text",
  });
  openDialog();
  await choose("Anna Banks");

  create();

  await waitFor(() =>
    expect(addToast).toHaveBeenCalledExactlyOnceWith({ title: FAILED, type: "error" }),
  );
  expect(readMutualFollows).toHaveBeenCalledOnce();
  expect(chosenPerson("Anna Banks")).toBeInTheDocument();
});

it("stays open while the chat is being created", async () => {
  answerPages([anna]);
  const answer = Promise.withResolvers<typeof refusal>();
  createDirectMessage.mockReturnValue(answer.promise);
  const onOpenChange = openDialog();
  await choose("Anna Banks");
  create();
  const close = screen.getByRole("button", { name: "Close" });

  fireEvent.click(close);
  expect(onOpenChange).not.toHaveBeenCalled();

  await act(async () => answer.resolve(refusal));
  fireEvent.click(close);
  expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false);
});

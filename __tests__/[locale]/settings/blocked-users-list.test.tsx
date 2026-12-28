import { act, cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { BlockedUsersQuery } from "@/app/api/read/blocked-users/blocked-users.generated";
import type { ReadResult } from "@/lib/graphql/read-for";
import { stubIntersectionObserver } from "../../helpers/intersection-observer";
import { renderWithMessages } from "../../helpers/render-with-messages";

type BlockedUsers = BlockedUsersQuery["blockedUsers"];
type Answer = ReadResult<BlockedUsers>;

const { readBlockedUsers, unblockUser, toast } = vi.hoisted(() => ({
  readBlockedUsers: vi.fn<(variables: unknown) => Promise<Answer>>(),
  unblockUser: vi.fn(),
  toast: { add: vi.fn() },
}));

vi.mock("@/app/api/read/blocked-users/read-blocked-users", () => ({ readBlockedUsers }));
vi.mock("@/components/profile/actions", () => ({ unblockUser }));
vi.mock("@/components/auth/page-person", () => ({ usePageSubject: () => "me" }));
vi.mock("@/components/ui/toast", () => ({ toast }));

import { BlockedUsersList } from "@/app/[locale]/settings/blocked/blocked-users-list";

const NOBODY_BLOCKED = "You haven't blocked anyone";
const WORKED = { kind: "worked", data: { __typename: "UnblockUserResponse" } };
const lastPage = { hasNextPage: false, endCursor: null };
const nextPage = { hasNextPage: true, endCursor: "cursor-1" };

function blocked(numbers: number[], pageInfo: BlockedUsers["pageInfo"] = lastPage): BlockedUsers {
  return {
    edges: numbers.map((i) => ({ node: { id: `user-${i}`, displayName: `Blocked ${i}` } })),
    pageInfo,
  };
}

function renderList(firstPage: BlockedUsers) {
  renderWithMessages(
    <>
      <h3 id="blocked-users-heading">Blocked users</h3>
      <BlockedUsersList firstPage={firstPage} />
    </>,
  );
}

function shownNames() {
  return screen.queryAllByRole("listitem").map((row) => within(row).getByText(/^Blocked/).textContent);
}

function unblockButton(name: string) {
  const row = screen.getAllByRole("listitem").find((item) => within(item).queryByText(name));
  return within(row!).getByRole("button", { name: `Unblock ${name}` });
}

async function unblock(name: string) {
  const button = unblockButton(name);
  button.focus();
  await act(async () => fireEvent.click(button));
}

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

it("says so when nobody is blocked, and asks for nothing", () => {
  renderList(blocked([]));

  expect(screen.getByText(NOBODY_BLOCKED)).toBeInTheDocument();
  expect(readBlockedUsers).not.toHaveBeenCalled();
});

it("says it is loading at the end of the list, puts the next page after the first, and stops", async () => {
  const { intersect, intersectIfObserved } = stubIntersectionObserver();
  const answer = Promise.withResolvers<Answer>();
  readBlockedUsers.mockReturnValueOnce(answer.promise);
  renderList(blocked([1, 2], nextPage));
  expect(screen.getByRole("status")).toBeEmptyDOMElement();

  await intersect();

  expect(screen.getByRole("status")).toHaveTextContent("Loading…");
  await act(async () => answer.resolve({ kind: "loaded", data: blocked([3]) }));
  intersectIfObserved();

  expect(shownNames()).toEqual(["Blocked 1", "Blocked 2", "Blocked 3"]);
  expect(screen.getByRole("status")).toBeEmptyDOMElement();
  expect(readBlockedUsers.mock.calls).toEqual([[{ after: "cursor-1" }]]);
});

it("keeps the list when the next page fails, and tries again, though every row above has gone", async () => {
  const { intersect } = stubIntersectionObserver();
  readBlockedUsers
    .mockResolvedValueOnce({ kind: "failed" })
    .mockResolvedValueOnce({ kind: "loaded", data: blocked([2]) });
  unblockUser.mockResolvedValue(WORKED);
  renderList(blocked([1], nextPage));

  await intersect();

  const retry = await screen.findByRole("button", { name: "Try again" });
  expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong");
  expect(shownNames()).toEqual(["Blocked 1"]);
  await unblock("Blocked 1");
  expect(screen.queryByText(NOBODY_BLOCKED)).not.toBeInTheDocument();

  retry.focus();
  await act(async () => fireEvent.click(retry));

  expect(shownNames()).toEqual(["Blocked 2"]);
  expect(screen.getByRole("heading", { name: "Blocked users" })).toHaveFocus();
});

it("leaves an unblocked person out for good, and says so when nobody is left", async () => {
  const { intersect } = stubIntersectionObserver();
  readBlockedUsers.mockResolvedValueOnce({ kind: "loaded", data: blocked([3]) });
  unblockUser.mockResolvedValue(WORKED);
  renderList(blocked([1, 2], nextPage));

  await unblock("Blocked 1");
  expect(unblockUser).toHaveBeenCalledExactlyOnceWith("me", "user-1");
  expect(shownNames()).toEqual(["Blocked 2"]);

  await intersect();
  await screen.findByText("Blocked 3");
  expect(shownNames()).toEqual(["Blocked 2", "Blocked 3"]);

  await unblock("Blocked 2");
  await unblock("Blocked 3");
  expect(screen.getByText(NOBODY_BLOCKED)).toBeInTheDocument();
  expect(toast.add).not.toHaveBeenCalled();
});

it("keeps a person who could not be unblocked, and the focus on their button", async () => {
  unblockUser.mockResolvedValue({ kind: "failed" });
  renderList(blocked([1]));

  await unblock("Blocked 1");

  expect(toast.add).toHaveBeenCalledExactlyOnceWith({
    title: "Something went wrong. Try again.",
    type: "error",
  });
  expect(shownNames()).toEqual(["Blocked 1"]);
  expect(unblockButton("Blocked 1")).toHaveFocus();
});

it("moves the focus to the next person, else to the one above, else to the heading", async () => {
  unblockUser.mockResolvedValue(WORKED);
  renderList(blocked([1, 2, 3]));

  await unblock("Blocked 2");
  expect(unblockButton("Blocked 3")).toHaveFocus();

  await unblock("Blocked 3");
  expect(unblockButton("Blocked 1")).toHaveFocus();

  await unblock("Blocked 1");
  expect(screen.getByRole("heading", { name: "Blocked users" })).toHaveFocus();
});

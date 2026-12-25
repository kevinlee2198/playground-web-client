import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import messages from "../../../messages/en.json";
import type { MutualFollowUser } from "@/lib/types/chat";
import type { UserSearchResultFragment } from "@/components/search/user-search-result.generated";
import { foundPeople, type SearchAnswer } from "../../helpers/found-users";

const { mockLoadMutualFollows, mockSearchUsers, mockFollowUser } = vi.hoisted(() => ({
  mockLoadMutualFollows: vi.fn(),
  mockSearchUsers: vi.fn(),
  mockFollowUser: vi.fn(),
}));

vi.mock("@/app/[locale]/chat/actions", () => ({ loadMutualFollows: mockLoadMutualFollows }));
vi.mock("@/app/api/read/search-users/read-search-users", () => ({
  readSearchUsers: mockSearchUsers,
}));
vi.mock("@/app/[locale]/user/[username]/actions", () => ({
  followUser: mockFollowUser,
  unfollowUser: vi.fn(),
}));
vi.mock("@/components/profile/follow-request-actions", () => ({
  cancelFollowRequest: vi.fn(),
}));
vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn(), close: vi.fn() } }));

import { MutualFollowSelector } from "@/components/chat/mutual-follow-selector";

function mutual(id: string, displayName: string): MutualFollowUser {
  return {
    id,
    displayName,
    username: displayName.toLowerCase().replace(" ", ""),
    profilePicture: null,
  } as unknown as MutualFollowUser;
}

function searched(id: string, displayName: string): UserSearchResultFragment {
  return {
    id,
    username: displayName.toLowerCase().replace(" ", ""),
    firstName: null,
    lastName: null,
    displayName,
    viewerFollowsUser: false,
    userFollowsViewer: true,
    viewerSentFollowRequest: null,
  };
}

const me = mutual("1", "Me Myself");
const anna = mutual("2", "Anna Banks");
const ben = mutual("3", "Ben Cole");
const zed = searched("9", "Zed Quill");
const yan = searched("10", "Yan Reed");

function connection(users: MutualFollowUser[]) {
  return { edges: users.map((node) => ({ cursor: node.id, node })) };
}

function renderSelector() {
  return render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <MutualFollowSelector
        selectedIds={[]}
        onSelectionChange={vi.fn()}
        excludeUserIds={[ben.id]}
        currentUserId={me.id}
      />
    </NextIntlClientProvider>,
  );
}

async function renderLoadedSelector() {
  renderSelector();
  await screen.findByText("Anna Banks");
}

function search(text: string) {
  fireEvent.change(screen.getByRole("textbox", { name: "Search people…" }), {
    target: { value: text },
  });
}

beforeEach(() => {
  mockLoadMutualFollows.mockResolvedValue(connection([me, anna, ben]));
  mockSearchUsers.mockResolvedValue(foundPeople(zed));
});

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe("MutualFollowSelector", () => {
  it("lists mutual follows without the viewer and the excluded users", async () => {
    renderSelector();

    expect(await screen.findByText("Anna Banks")).toBeInTheDocument();
    expect(screen.queryByText("Me Myself")).not.toBeInTheDocument();
    expect(screen.queryByText("Ben Cole")).not.toBeInTheDocument();
    expect(mockLoadMutualFollows).toHaveBeenCalledTimes(1);
  });

  it("says it is loading people, as text inside a status, while the mutual follows first load", () => {
    mockLoadMutualFollows.mockReturnValue(new Promise(() => {}));

    renderSelector();

    expect(screen.getByRole("status")).toHaveTextContent("Loading…");
  });

  it("says it is searching in a status that was there, empty, before the server search started, and empties it after", async () => {
    const results = Promise.withResolvers<SearchAnswer>();
    mockSearchUsers.mockReturnValue(results.promise);
    await renderLoadedSelector();
    const [, searchStatus] = screen.getAllByRole("status");
    expect(searchStatus).toBeEmptyDOMElement();

    search("zed");

    await waitFor(() => expect(searchStatus).toHaveTextContent("Searching…"));
    expect(screen.getAllByRole("status")).toContain(searchStatus);

    await act(async () => results.resolve(foundPeople(zed)));
    await waitFor(() => expect(searchStatus).toBeEmptyDOMElement());
  });

  it("says it is loading people in the status that was there before it reloads after a follow, and empties it after", async () => {
    mockFollowUser.mockResolvedValue({ success: true, type: "followed" });
    await renderLoadedSelector();
    const [loadStatus] = screen.getAllByRole("status");
    expect(loadStatus).toBeEmptyDOMElement();
    search("zed");
    await screen.findByText("Zed Quill");
    const reload = Promise.withResolvers<unknown>();
    mockLoadMutualFollows.mockReturnValueOnce(reload.promise);

    fireEvent.click(screen.getByRole("button", { name: "Follow Zed Quill" }));

    await waitFor(() => expect(loadStatus).toHaveTextContent("Loading…"));
    expect(screen.getAllByRole("status")).toContain(loadStatus);

    await act(async () => reload.resolve(connection([me, anna, ben])));
    await waitFor(() => expect(loadStatus).toBeEmptyDOMElement());
  });

  it("filters mutual follows locally when the query matches one", async () => {
    await renderLoadedSelector();

    search("ann");
    await act(() => new Promise((resolve) => setTimeout(resolve, 400)));

    expect(screen.getByText("Anna Banks")).toBeInTheDocument();
    expect(mockSearchUsers).not.toHaveBeenCalled();
  });

  it("searches the server when no mutual follow matches, and drops those results when the query clears", async () => {
    await renderLoadedSelector();

    search("zed");

    expect(await screen.findByText("Zed Quill")).toBeInTheDocument();
    expect(screen.getByText("Mutual follow required to send messages")).toBeInTheDocument();
    expect(screen.queryByText("Anna Banks")).not.toBeInTheDocument();
    expect(mockSearchUsers).toHaveBeenCalledWith({ input: { query: "zed" }, first: 20 });

    search("");

    expect(await screen.findByText("Anna Banks")).toBeInTheDocument();
    expect(screen.queryByText("Zed Quill")).not.toBeInTheDocument();
  });

  it("ignores an older search that answers after a newer one", async () => {
    const older = Promise.withResolvers<SearchAnswer>();
    const newer = Promise.withResolvers<SearchAnswer>();
    mockSearchUsers.mockReturnValueOnce(older.promise).mockReturnValueOnce(newer.promise);
    await renderLoadedSelector();
    search("ze");
    await waitFor(() => expect(mockSearchUsers).toHaveBeenCalledTimes(1));
    search("ya");
    await waitFor(() => expect(mockSearchUsers).toHaveBeenCalledTimes(2));

    await act(async () => newer.resolve(foundPeople(yan)));
    await act(async () => older.resolve(foundPeople(zed)));

    expect(screen.getByText("Yan Reed")).toBeInTheDocument();
    expect(screen.queryByText("Zed Quill")).not.toBeInTheDocument();
  });

  it("says nobody was found when the server search comes back empty", async () => {
    mockSearchUsers.mockResolvedValue(foundPeople());
    await renderLoadedSelector();

    search("nobody");

    expect(await screen.findByText("No people found")).toBeInTheDocument();
  });

  it("reloads mutual follows after following someone from the search results", async () => {
    mockFollowUser.mockResolvedValue({ success: true, type: "followed" });
    await renderLoadedSelector();
    search("zed");
    await screen.findByText("Zed Quill");
    mockLoadMutualFollows.mockResolvedValue(
      connection([me, anna, ben, mutual(zed.id, zed.displayName)]),
    );

    fireEvent.click(screen.getByRole("button", { name: "Follow Zed Quill" }));

    await waitFor(() => expect(mockLoadMutualFollows).toHaveBeenCalledTimes(2));
    expect(await screen.findByRole("checkbox")).toBeInTheDocument();
    expect(screen.getByText("Zed Quill")).toBeInTheDocument();
    expect(screen.queryByText("Mutual follow required to send messages")).not.toBeInTheDocument();
  });

  it("searches again with a spinner, not the earlier answer, when a query is typed again", async () => {
    await renderLoadedSelector();
    search("zed");
    await screen.findByText("Zed Quill");
    search("");
    await screen.findByText("Anna Banks");
    mockSearchUsers.mockReturnValueOnce(new Promise(() => {}));

    search("zed");

    await waitFor(() => expect(mockSearchUsers).toHaveBeenCalledTimes(2));
    expect(screen.queryByText("Zed Quill")).not.toBeInTheDocument();
    expect(screen.queryByText("No people found")).not.toBeInTheDocument();
  });

  it("shows the spinner while it reloads mutual follows after a follow", async () => {
    mockFollowUser.mockResolvedValue({ success: true, type: "followed" });
    await renderLoadedSelector();
    search("zed");
    await screen.findByText("Zed Quill");
    mockLoadMutualFollows.mockReturnValueOnce(new Promise(() => {}));

    fireEvent.click(screen.getByRole("button", { name: "Follow Zed Quill" }));

    await waitFor(() => expect(mockLoadMutualFollows).toHaveBeenCalledTimes(2));
    expect(screen.queryByRole("textbox", { name: "Search people…" })).not.toBeInTheDocument();
    expect(screen.queryByText("Anna Banks")).not.toBeInTheDocument();
  });
});

import { act, fireEvent, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import type { SearchUsersResult } from "@/lib/types/user";
import { found } from "../../helpers/found-users";
import { renderWithMessages } from "../../helpers/render-with-messages";

const { searchUsers, router } = vi.hoisted(() => ({
  searchUsers: vi.fn(),
  router: { replace: vi.fn() },
}));

vi.mock("@/components/search/actions", () => ({ searchUsers }));
vi.mock("@/components/search/user-search-result", () => ({
  UserSearchResult: ({ user }: { user: { displayName: string } }) => <p>{user.displayName}</p>,
}));
vi.mock("@/components/playground/page-for", () => ({
  pageFor: (_needs: string, render: (viewer: null) => Promise<ReactNode>) => render(null),
}));
vi.mock("@/i18n/navigation", () => ({ useRouter: () => router }));
vi.mock("next-intl/server", () => ({ getTranslations: async () => (key: string) => key }));

import SearchPage from "@/app/[locale]/search/page";

const FAILURE = "Failed to search. Please try again.";
const FAILED: SearchUsersResult = { success: false, edges: null, pageInfo: null };

async function pageAt(query: string | undefined, result?: SearchUsersResult) {
  if (result) searchUsers.mockResolvedValueOnce(result);
  const page = await SearchPage({
    params: Promise.resolve({ locale: "en" }),
    searchParams: Promise.resolve({ q: query }),
  });
  searchUsers.mockClear();
  return <>{page}</>;
}

async function openAli() {
  return renderWithMessages(await pageAt("ali", found("alice", "Alice", "cursor-ali")));
}

function searchBox() {
  return screen.getByRole<HTMLInputElement>("textbox", { name: "Search users…" });
}

function type(text: string) {
  fireEvent.change(searchBox(), { target: { value: text } });
}

async function press(name: string) {
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name }));
  });
}

beforeEach(() => {
  vi.resetAllMocks();
});

it.each([undefined, "", "  "])("shows an empty box and no result text for the search %o", async (q) => {
  renderWithMessages(await pageAt(q));

  expect(searchBox()).toHaveValue("");
  expect(screen.queryByText("No users found")).not.toBeInTheDocument();
});

it("says so when a search finds nobody", async () => {
  renderWithMessages(await pageAt("zed", { ...found("zed", "Zed"), edges: [] }));

  expect(screen.getByText("No users found")).toBeInTheDocument();
});

it("shows the failure and the searched text when the search fails", async () => {
  renderWithMessages(await pageAt("ali", FAILED));

  expect(screen.getByRole("alert")).toHaveTextContent(FAILURE);
  expect(searchBox()).toHaveValue("ali");
  expect(screen.queryByText("No users found")).not.toBeInTheDocument();
});

it("shows the results when the same search, made again elsewhere, works after a failure", async () => {
  const { rerender } = renderWithMessages(await pageAt("ali", FAILED));

  rerender(await pageAt("ali", found("alice", "Alice")));

  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(screen.getByText("Alice")).toBeInTheDocument();
});

it("goes to the address of the trimmed text and leaves the search to the page", async () => {
  await openAli();
  type(" bob & co ");

  await press("Search");

  expect(router.replace).toHaveBeenCalledExactlyOnceWith("/search?q=bob%20%26%20co");
  expect(searchUsers).not.toHaveBeenCalled();
});

it("searches the text in the box, also when it was typed before the page was ready", async () => {
  await openAli();
  searchBox().value = "bob";

  await press("Search");

  expect(router.replace).toHaveBeenCalledExactlyOnceWith("/search?q=bob");
  expect(searchBox()).toHaveValue("bob");
});

it("goes nowhere without a text", async () => {
  await openAli();
  type("  ");

  await press("Search");

  expect(router.replace).not.toHaveBeenCalled();
});

it("shows the results and the text of a search made elsewhere, and loads more of it", async () => {
  const { rerender } = await openAli();

  rerender(await pageAt("bob", found("bob", "Bob", "cursor-bob")));

  expect(searchBox()).toHaveValue("bob");
  expect(screen.getByText("Bob")).toBeInTheDocument();
  expect(screen.queryByText("Alice")).not.toBeInTheDocument();

  searchUsers.mockResolvedValueOnce(found("bobby", "Bobby"));
  await press("Load More");

  expect(searchUsers).toHaveBeenCalledExactlyOnceWith("bob", 20, "cursor-bob");
  expect(screen.getByText("Bobby")).toBeInTheDocument();
});

it("keeps the focus and the text typed meanwhile when the results of its own search arrive", async () => {
  const { rerender } = await openAli();
  const box = searchBox();
  box.focus();
  type("bob");
  await press("Search");
  type("bobby");

  rerender(await pageAt("bob", found("bob", "Bob")));

  expect(screen.getByText("Bob")).toBeInTheDocument();
  expect(searchBox()).toBe(box);
  expect(box).toHaveFocus();
  expect(box).toHaveValue("bobby");
});

it("shows the searched text again when the person comes back to their own search", async () => {
  const { rerender } = await openAli();
  type("bob");
  await press("Search");
  rerender(await pageAt("bob", found("bob", "Bob")));
  rerender(await pageAt("carol", found("carol", "Carol")));

  rerender(await pageAt("bob", found("bob", "Bob")));

  expect(searchBox()).toHaveValue("bob");
});

it("leaves out a late Load More answer of the previous search", async () => {
  const answer = Promise.withResolvers<SearchUsersResult>();
  const { rerender } = await openAli();
  searchUsers.mockReturnValueOnce(answer.promise);
  await press("Load More");

  rerender(await pageAt("bob", found("bob", "Bob")));
  await act(async () => answer.resolve(found("alina", "Alina", "cursor-alina")));

  expect(screen.getByText("Bob")).toBeInTheDocument();
  expect(screen.queryByText("Alina")).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Load More" })).not.toBeInTheDocument();
});

it("loads more of the search that is shown while another text stands in the box", async () => {
  await openAli();
  type("bob");

  searchUsers.mockResolvedValueOnce(found("alina", "Alina"));
  await press("Load More");

  expect(searchUsers).toHaveBeenCalledExactlyOnceWith("ali", 20, "cursor-ali");
  expect(searchBox()).toHaveValue("bob");
});

it("keeps the results when Load More gets no answer, and pressing it again adds the next ones", async () => {
  await openAli();
  searchUsers.mockRejectedValueOnce(new TypeError("Failed to fetch"));

  await press("Load More");

  expect(screen.getByRole("alert")).toHaveTextContent(FAILURE);
  expect(screen.getByText("Alice")).toBeInTheDocument();

  searchUsers.mockResolvedValueOnce(found("alina", "Alina"));
  await press("Load More");

  expect(screen.getByText("Alice")).toBeInTheDocument();
  expect(screen.getByText("Alina")).toBeInTheDocument();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

it("keeps the focus on Load More while and after more results load", async () => {
  const answer = Promise.withResolvers<SearchUsersResult>();
  await openAli();
  searchUsers.mockReturnValueOnce(answer.promise);
  const loadMore = screen.getByRole("button", { name: "Load More" });
  loadMore.focus();

  await press("Load More");

  expect(loadMore).toHaveAttribute("aria-disabled", "true");
  expect(loadMore).toBeEnabled();
  expect(loadMore).toHaveFocus();

  await act(async () => answer.resolve(found("alina", "Alina", "cursor-alina")));

  expect(screen.getByText("Alina")).toBeInTheDocument();
  expect(loadMore).toHaveFocus();
});

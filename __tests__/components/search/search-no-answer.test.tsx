import { act, fireEvent, screen } from "@testing-library/react";
import type { ComponentProps, ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { SearchUsersResult } from "@/lib/types/user";
import { ErrorPage } from "../../helpers/error-page";
import { renderWithMessages } from "../../helpers/render-with-messages";

const { searchUsers, router } = vi.hoisted(() => ({
  searchUsers: vi.fn(),
  router: { push: vi.fn(), replace: vi.fn() },
}));

vi.mock("@/components/search/actions", () => ({ searchUsers }));
vi.mock("@/components/search/user-search-result", () => ({
  UserSearchResult: ({ user }: { user: { displayName: string } }) => <p>{user.displayName}</p>,
}));
vi.mock("@/i18n/navigation", () => ({
  useRouter: () => router,
  Link: ({ children, ...props }: ComponentProps<"a">) => <a {...props}>{children}</a>,
}));

import { MobileSearchOverlay } from "@/components/search/mobile-search-overlay";
import { NavbarSearch } from "@/components/search/navbar-search";
import { SearchResultsList } from "@/components/search/search-results-list";

const FAILURE = "Failed to search. Please try again.";

function found(username: string, displayName: string, endCursor: string | null = null) {
  return {
    success: true,
    edges: [
      {
        cursor: username,
        node: {
          id: username,
          username,
          firstName: displayName,
          lastName: "",
          displayName,
          viewerFollowsUser: false,
          userFollowsViewer: false,
          viewerSentFollowRequest: null,
        },
      },
    ],
    pageInfo: { hasNextPage: endCursor !== null, endCursor },
  } satisfies SearchUsersResult;
}

function noAnswer() {
  return Promise.reject(new TypeError("Failed to fetch"));
}

async function settle(milliseconds = 0) {
  await act(() => vi.advanceTimersByTimeAsync(milliseconds));
}

async function press(name: string) {
  fireEvent.click(screen.getByRole("button", { name }));
  await settle();
}

function searchBox() {
  return screen.getByPlaceholderText("Search users…");
}

function renderPage(content: ReactNode) {
  renderWithMessages(<ErrorPage>{content}</ErrorPage>);
}

function renderResults() {
  const { edges, pageInfo } = found("alice", "Alice", "cursor-1");
  renderPage(
    <SearchResultsList
      initialQuery="ali"
      initialEdges={edges}
      initialPageInfo={pageInfo}
      initialHasError={false}
    />,
  );
}

function expectFailureOnPage() {
  expect(screen.queryByText("Error page")).not.toBeInTheDocument();
  expect(screen.getByText(FAILURE)).toBeInTheDocument();
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it("keeps the page and the typed text when the search in the navbar gets no answer", async () => {
  searchUsers.mockImplementation(noAnswer);
  renderPage(<NavbarSearch />);
  fireEvent.click(searchBox());
  fireEvent.change(searchBox(), { target: { value: "ali" } });

  await settle(300);

  expect(searchUsers).toHaveBeenCalledOnce();
  expectFailureOnPage();
  expect(screen.getByRole("alert")).toHaveTextContent(FAILURE);
  expect(searchBox()).toHaveValue("ali");
});

it("keeps the typed text when the search on a small screen gets no answer, and Try again searches again", async () => {
  searchUsers.mockImplementationOnce(noAnswer);
  renderPage(<MobileSearchOverlay open onOpenChange={vi.fn()} />);
  fireEvent.change(searchBox(), { target: { value: "ali" } });

  await settle(300);

  expectFailureOnPage();
  expect(searchBox()).toHaveValue("ali");

  searchUsers.mockResolvedValueOnce(found("alice", "Alice"));
  await press("Try again");

  expect(screen.getByText("Alice")).toBeInTheDocument();
  expect(screen.queryByText(FAILURE)).not.toBeInTheDocument();
});

it("keeps the search page and the typed text when a search gets no answer", async () => {
  searchUsers.mockImplementation(noAnswer);
  renderResults();
  fireEvent.change(searchBox(), { target: { value: "bob" } });

  await press("Search");

  expectFailureOnPage();
  expect(screen.getByRole("alert")).toHaveTextContent(FAILURE);
  expect(screen.queryByText("Alice")).not.toBeInTheDocument();
  expect(searchBox()).toHaveValue("bob");
  expect(screen.queryByText("No users found")).not.toBeInTheDocument();
});

it("keeps the results when Load More gets no answer, and pressing it again adds the next ones", async () => {
  searchUsers.mockImplementationOnce(noAnswer);
  renderResults();

  await press("Load More");

  expectFailureOnPage();
  expect(screen.getByText("Alice")).toBeInTheDocument();

  searchUsers.mockResolvedValueOnce(found("bob", "Bob"));
  await press("Load More");

  expect(screen.getByText("Alice")).toBeInTheDocument();
  expect(screen.getByText("Bob")).toBeInTheDocument();
  expect(screen.queryByText(FAILURE)).not.toBeInTheDocument();
});

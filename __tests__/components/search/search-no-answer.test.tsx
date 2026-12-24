import { act, fireEvent, screen } from "@testing-library/react";
import type { ComponentProps, ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ErrorPage } from "../../helpers/error-page";
import { found } from "../../helpers/found-users";
import { renderWithMessages } from "../../helpers/render-with-messages";

const { searchUsers, router } = vi.hoisted(() => ({
  searchUsers: vi.fn(),
  router: { push: vi.fn() },
}));

vi.mock("@/components/search/actions", () => ({ searchUsers }));
vi.mock("@/components/search/user-search-result", () => ({
  UserSearchResult: ({ user }: { user: { displayName: string } }) => <p>{user.displayName}</p>,
}));
vi.mock("@/i18n/navigation", () => ({
  useRouter: () => router,
  getPathname: () => "/en/search",
  Link: ({ children, ...props }: ComponentProps<"a">) => <a {...props}>{children}</a>,
}));

import { MobileSearchOverlay } from "@/components/search/mobile-search-overlay";
import { NavbarSearch } from "@/components/search/navbar-search";

const FAILURE = "Failed to search. Please try again.";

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

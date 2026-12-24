import { act, fireEvent, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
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
  Link: ({ children }: { children: ReactNode }) => children,
}));

import { NavbarSearch } from "@/components/search/navbar-search";

function searchBox() {
  return screen.getByPlaceholderText<HTMLInputElement>("Search users…");
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers();
  localStorage.clear();
});

afterEach(() => {
  vi.useRealTimers();
});

it("keeps the text typed before the page was ready and searches it", () => {
  renderWithMessages(<NavbarSearch />);
  searchBox().value = "bob & co";

  fireEvent.focus(searchBox());
  fireEvent.submit(searchBox());

  expect(searchBox()).toHaveValue("bob & co");
  expect(router.push).toHaveBeenCalledExactlyOnceWith("/search?q=bob%20%26%20co");
});

it("goes nowhere without a text", () => {
  renderWithMessages(<NavbarSearch />);
  fireEvent.change(searchBox(), { target: { value: "  " } });

  fireEvent.submit(searchBox());

  expect(router.push).not.toHaveBeenCalled();
});

it("opens the highlighted person on Enter instead of searching", async () => {
  searchUsers.mockResolvedValue(found("alice", "Alice"));
  renderWithMessages(<NavbarSearch />);
  fireEvent.change(searchBox(), { target: { value: "ali" } });
  await act(() => vi.advanceTimersByTimeAsync(300));
  fireEvent.keyDown(searchBox(), { key: "ArrowDown" });

  const mayStillSubmit = fireEvent.keyDown(searchBox(), { key: "Enter" });

  expect(mayStillSubmit).toBe(false);
  expect(router.push).toHaveBeenCalledExactlyOnceWith("/user/alice");
});

it("searches the text on Enter once Escape has closed the list with a highlighted person", async () => {
  searchUsers.mockResolvedValue(found("alice", "Alice"));
  renderWithMessages(<NavbarSearch />);
  fireEvent.change(searchBox(), { target: { value: "ali" } });
  await act(() => vi.advanceTimersByTimeAsync(300));
  fireEvent.keyDown(searchBox(), { key: "ArrowDown" });
  fireEvent.keyDown(searchBox(), { key: "Escape" });

  const maySubmit = fireEvent.keyDown(searchBox(), { key: "Enter" });

  expect(maySubmit).toBe(true);
  expect(router.push).not.toHaveBeenCalled();
});

it("puts a recent search in the box and searches it", () => {
  renderWithMessages(<NavbarSearch />);
  fireEvent.change(searchBox(), { target: { value: "bob" } });
  fireEvent.submit(searchBox());
  fireEvent.change(searchBox(), { target: { value: "" } });
  act(() => vi.advanceTimersByTime(300));
  fireEvent.click(searchBox());

  fireEvent.click(screen.getByRole("button", { name: "bob" }));

  expect(searchBox()).toHaveValue("bob");
  expect(router.push).toHaveBeenLastCalledWith("/search?q=bob");
});

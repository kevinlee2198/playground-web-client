import { act, fireEvent, screen } from "@testing-library/react";
import type { ComponentProps } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, expect, it, onTestFinished, vi } from "vitest";
import { ErrorPage } from "../../helpers/error-page";
import { found, foundPeople, type SearchAnswer } from "../../helpers/found-users";
import { renderWithMessages, WithMessages } from "../../helpers/render-with-messages";

const { readSearchUsers, router } = vi.hoisted(() => ({
  readSearchUsers: vi.fn<() => Promise<SearchAnswer>>(),
  router: { push: vi.fn() },
}));

vi.mock("@/app/api/read/search-users/read-search-users", () => ({ readSearchUsers }));
vi.mock("@/i18n/navigation", () => ({
  useRouter: () => router,
  getPathname: () => "/en/search",
  Link: ({
    children,
    onClick,
    onNavigate,
    ...props
  }: ComponentProps<"a"> & { onNavigate: () => void }) => (
    <a
      {...props}
      onClick={(event) => {
        onClick?.(event);
        onNavigate();
      }}
    >
      {children}
    </a>
  ),
}));

import { NavbarSearch } from "@/components/search/navbar-search";

const followedLink = vi.fn();

function followLink(event: MouseEvent) {
  const link = event.target instanceof Element ? event.target.closest("a") : null;
  if (!link) return;
  event.preventDefault();
  followedLink(link.getAttribute("href"));
}

function searchBox() {
  return screen.getByRole<HTMLInputElement>("combobox", { name: "Search users…" });
}

function storeRecentSearches(...searches: string[]) {
  localStorage.setItem("playground-recent-searches", JSON.stringify(searches));
}

function storedRecentSearches() {
  return JSON.parse(localStorage.getItem("playground-recent-searches") ?? "[]");
}

function enter(value: string) {
  fireEvent.input(searchBox(), { target: { value }, inputType: "insertText" });
}

async function wait(milliseconds: number) {
  await act(() => vi.advanceTimersByTimeAsync(milliseconds));
}

async function type(value: string) {
  enter(value);
  await wait(300);
}

async function press(key: string) {
  const isDefaultAllowed = fireEvent.keyDown(searchBox(), { key });
  await wait(0);
  return isDefaultAllowed;
}

function expectHighlighted(name: string | RegExp) {
  const option = screen.getByRole("option", { name });
  expect(searchBox()).toHaveAttribute("aria-activedescendant", option.id);
}

function expectNothingHighlighted() {
  expect(searchBox()).not.toHaveAttribute("aria-activedescendant");
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers();
  localStorage.clear();
  document.addEventListener("click", followLink);
});

afterEach(() => {
  document.removeEventListener("click", followLink);
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it("keeps the text typed before the page was ready and searches it", async () => {
  const consoleError = vi.spyOn(console, "error");
  const page = (
    <WithMessages>
      <NavbarSearch />
    </WithMessages>
  );
  const container = document.createElement("div");
  container.innerHTML = renderToString(page);
  document.body.append(container);
  searchBox().value = "bob & co";
  storeRecentSearches("carol");

  const root = await act(async () => hydrateRoot(container, page));
  onTestFinished(() => {
    act(() => root.unmount());
    container.remove();
  });
  act(() => searchBox().focus());
  fireEvent.submit(searchBox());

  expect(searchBox()).toHaveValue("bob & co");
  expect(router.push).toHaveBeenCalledExactlyOnceWith("/search?q=bob%20%26%20co");
  expect(consoleError).not.toHaveBeenCalled();
});

it("goes nowhere without a text", () => {
  renderWithMessages(<NavbarSearch />);
  enter("  ");

  fireEvent.submit(searchBox());

  expect(router.push).not.toHaveBeenCalled();
});

it("moves through the people found with the arrows and opens the highlighted one on Enter", async () => {
  readSearchUsers.mockResolvedValue(found("alice", "Alice"));
  renderWithMessages(<NavbarSearch />);
  await type("ali");
  expect(screen.getByRole("listbox", { name: "Results" })).toBeInTheDocument();
  expectNothingHighlighted();

  await press("ArrowDown");
  expectHighlighted(/^Alice/);
  await press("ArrowDown");
  expectHighlighted("View all results");
  await press("ArrowUp");
  expectHighlighted(/^Alice/);

  expect(await press("Enter")).toBe(false);

  expect(followedLink).toHaveBeenCalledExactlyOnceWith("/user/alice");
  expect(router.push).not.toHaveBeenCalled();
  expect(storedRecentSearches()).toEqual(["ali"]);
  expect(searchBox()).toHaveAttribute("aria-expanded", "false");
});

it("opens the recent searches with the first arrow and searches the highlighted one on Enter", async () => {
  storeRecentSearches("carol", "bob");
  renderWithMessages(<NavbarSearch />);

  await press("ArrowDown");
  expect(screen.getByRole("listbox", { name: "Recent" })).toBeInTheDocument();
  expectNothingHighlighted();

  await press("ArrowDown");
  expectHighlighted("carol");
  await press("ArrowDown");
  expectHighlighted("bob");
  await press("Enter");

  expect(followedLink).toHaveBeenCalledExactlyOnceWith("/search?q=bob");
  expect(searchBox()).toHaveValue("bob");
  expect(storedRecentSearches()).toEqual(["bob", "carol"]);
});

it("searches the text on Enter when a new search has replaced the highlighted person", async () => {
  readSearchUsers.mockResolvedValueOnce(found("alice", "Alice"));
  readSearchUsers.mockReturnValueOnce(new Promise(() => {}));
  renderWithMessages(<NavbarSearch />);
  await type("ali");
  enter("alic");
  await press("ArrowDown");
  expectHighlighted(/^Alice/);

  await wait(300);
  expectNothingHighlighted();

  expect(await press("Enter")).toBe(true);
  expect(followedLink).not.toHaveBeenCalled();
});

it("closes the list on Escape and keeps the text, also on a second Escape", async () => {
  readSearchUsers.mockResolvedValue(found("alice", "Alice"));
  renderWithMessages(<NavbarSearch />);
  await type("ali");
  await press("ArrowDown");

  await press("Escape");
  expect(searchBox()).toHaveAttribute("aria-expanded", "false");
  await press("Escape");

  expect(searchBox()).toHaveValue("ali");
  expect(await press("Enter")).toBe(true);
  expect(followedLink).not.toHaveBeenCalled();
});

it("stays closed after an Escape pressed before the search began", async () => {
  readSearchUsers.mockResolvedValue(found("alice", "Alice"));
  renderWithMessages(<NavbarSearch />);
  enter("ali");

  await press("Escape");
  await wait(400);

  expect(searchBox()).toHaveAttribute("aria-expanded", "false");
  expect(searchBox()).toHaveValue("ali");
});

it("does not highlight the person under the pointer", async () => {
  readSearchUsers.mockResolvedValue(found("alice", "Alice"));
  renderWithMessages(<NavbarSearch />);
  await type("ali");

  const alice = screen.getByRole("option", { name: /^Alice/ });
  fireEvent.pointerMove(alice);
  fireEvent.mouseMove(alice);
  await wait(0);

  expectNothingHighlighted();
});

it("clears the recent searches and leaves the focus in the box", async () => {
  storeRecentSearches("carol");
  renderWithMessages(<NavbarSearch />);
  await press("ArrowDown");
  const clearAll = screen.getByRole("button", { name: "Clear all" });
  act(() => clearAll.focus());

  fireEvent.click(clearAll);

  expect(storedRecentSearches()).toEqual([]);
  expect(searchBox()).toHaveFocus();
  expect(searchBox()).toHaveAttribute("aria-expanded", "false");
});

it("says that it searches, then what came of it", async () => {
  const answer = Promise.withResolvers<SearchAnswer>();
  readSearchUsers.mockReturnValueOnce(answer.promise);
  renderWithMessages(<NavbarSearch />);

  await type("ali");
  expect(screen.getByRole("status")).toHaveTextContent("Searching…");

  await act(async () => answer.resolve(found("alice", "Alice")));
  expect(screen.getByRole("status")).toHaveTextContent("Results");

  readSearchUsers.mockResolvedValueOnce(foundPeople());
  await type("zzz");
  expect(screen.getByRole("status")).toHaveTextContent('No results for "zzz".');
});

it("keeps the page and the typed text when the search gets no answer", async () => {
  readSearchUsers.mockResolvedValue({ kind: "failed" });
  renderWithMessages(
    <ErrorPage>
      <NavbarSearch />
    </ErrorPage>,
  );

  await type("ali");

  expect(readSearchUsers).toHaveBeenCalledOnce();
  expect(screen.queryByText("Error page")).not.toBeInTheDocument();
  expect(screen.getByRole("status")).toHaveTextContent("Something went wrong. Try again.");
  expect(searchBox()).toHaveValue("ali");
});

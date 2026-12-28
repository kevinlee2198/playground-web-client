import { act, fireEvent, screen } from "@testing-library/react";
import { Fragment, StrictMode, type ComponentProps, type ReactNode } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { SearchUsersDocument } from "@/app/api/read/search-users/search-users.generated";
import { found, foundPeople, type SearchAnswer } from "../../helpers/found-users";
import { renderWithMessages } from "../../helpers/render-with-messages";

const { page, readFor, readSearchUsers, router } = vi.hoisted(() => ({
  page: { viewer: null as { name: string } | null },
  readFor: vi.fn<(...args: unknown[]) => Promise<SearchAnswer>>(),
  readSearchUsers: vi.fn<(variables: unknown) => Promise<SearchAnswer>>(),
  router: { replace: vi.fn(), refresh: vi.fn() },
}));

vi.mock("@/lib/graphql/read-for", () => ({ readFor }));
vi.mock("@/app/api/read/search-users/read-search-users", () => ({ readSearchUsers }));
vi.mock("@/components/profile/actions", () => ({ followUser: vi.fn(), unfollowUser: vi.fn() }));
vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn(), close: vi.fn() } }));
vi.mock("@/components/auth/page-person", () => ({ usePageSubject: () => "me" }));
vi.mock("@/components/playground/page-for", () => ({
  pageFor: (_needs: string, render: (viewer: typeof page.viewer) => Promise<ReactNode>) =>
    render(page.viewer),
}));
vi.mock("@/i18n/navigation", () => ({
  useRouter: () => router,
  Link: ({ children, ...props }: ComponentProps<"a">) => <a {...props}>{children}</a>,
}));
vi.mock("next-intl/server", () => ({ getTranslations: async () => (key: string) => key }));

import SearchPage from "@/app/[locale]/search/page";
import { followUser, unfollowUser } from "@/components/profile/actions";
import { toast } from "@/components/ui/toast";

const FAILED: SearchAnswer = { kind: "failed" };

async function pageAt(query: string | undefined, result?: SearchAnswer) {
  if (result) readFor.mockResolvedValueOnce(result);
  const content = await SearchPage({
    params: Promise.resolve({ locale: "en" }),
    searchParams: Promise.resolve({ q: query }),
  });
  return <>{content}</>;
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
  page.viewer = null;
});

it.each([undefined, "", "  "])("shows an empty box and no result text for the search %o", async (q) => {
  renderWithMessages(await pageAt(q));

  expect(searchBox()).toHaveValue("");
  expect(screen.queryByText("No users found")).not.toBeInTheDocument();
  expect(readFor).not.toHaveBeenCalled();
});

it("searches the trimmed text of the address, also for a visitor", async () => {
  await pageAt(" ali ", found("alice", "Alice"));

  expect(readFor).toHaveBeenCalledExactlyOnceWith(
    "anyone",
    SearchUsersDocument,
    { input: { query: "ali" }, first: 20 },
    expect.any(Function),
  );
});

it("says so when a search finds nobody", async () => {
  renderWithMessages(await pageAt("zed", foundPeople()));

  expect(screen.getByText("No users found")).toBeInTheDocument();
});

it("shows the failure and the searched text when the search fails", async () => {
  renderWithMessages(await pageAt("ali", FAILED));

  expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong");
  expect(searchBox()).toHaveValue("ali");
  expect(screen.queryByText("No users found")).not.toBeInTheDocument();
});

it("shows the results and goes on from the title when the same search works after a failure", async () => {
  const { rerender } = renderWithMessages(await pageAt("ali", FAILED));
  screen.getByRole("button", { name: "Try again" }).focus();

  rerender(await pageAt("ali", found("alice", "Alice")));

  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(screen.getByText("Alice")).toBeInTheDocument();
  expect(screen.getByRole("heading", { level: 1 })).toHaveFocus();
});

it("goes to the address of the trimmed text and leaves the search to the page", async () => {
  await openAli();
  type(" bob & co ");

  await press("Search");

  expect(router.replace).toHaveBeenCalledExactlyOnceWith("/search?q=bob%20%26%20co");
  expect(readSearchUsers).not.toHaveBeenCalled();
});

it("searches the text in the box, also when it was typed before the page was ready", async () => {
  await openAli();
  searchBox().value = "bob";

  await press("Search");

  expect(router.replace).toHaveBeenCalledExactlyOnceWith("/search?q=bob");
  expect(searchBox()).toHaveValue("bob");
});

it("reads the page again when the same text is searched again", async () => {
  await openAli();

  await press("Search");

  expect(router.refresh).toHaveBeenCalledOnce();
  expect(router.replace).not.toHaveBeenCalled();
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

  readSearchUsers.mockResolvedValueOnce(found("bobby", "Bobby"));
  await press("Load More");

  expect(readSearchUsers).toHaveBeenCalledExactlyOnceWith({
    input: { query: "bob" },
    first: 20,
    after: "cursor-bob",
  });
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
  const answer = Promise.withResolvers<SearchAnswer>();
  const { rerender } = await openAli();
  readSearchUsers.mockReturnValueOnce(answer.promise);
  await press("Load More");

  rerender(await pageAt("bob", found("bob", "Bob")));
  await act(async () => answer.resolve(found("alina", "Alina", "cursor-alina")));

  expect(screen.getByText("Bob")).toBeInTheDocument();
  expect(screen.queryByText("Alina")).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Load More" })).not.toBeInTheDocument();
});

it("shows how you follow a person as the newest search says, also when both searches found them", async () => {
  page.viewer = { name: "Me" };
  const alice = found("alice", "Alice").data.edges[0].node;
  const { rerender } = renderWithMessages(await pageAt("ali", foundPeople(alice)));
  expect(screen.getByRole("button", { name: "Follow Alice" })).toBeInTheDocument();

  rerender(await pageAt("alice", foundPeople({ ...alice, viewerFollowsUser: true })));

  expect(screen.getByRole("button", { name: "Unfollow Alice" })).toBeInTheDocument();
});

it("has the page that is open now read again when the search is left after a change, and when Undo follows somebody after that", async () => {
  page.viewer = { name: "Me" };
  vi.mocked(unfollowUser).mockResolvedValue({
    kind: "worked",
    data: { __typename: "UnfollowUserResponse", wasMutualFollow: true },
  });
  vi.mocked(followUser).mockResolvedValue({
    kind: "worked",
    data: { __typename: "FollowUserResponse" },
  });
  const alice = found("alice", "Alice").data.edges[0].node;
  const { unmount } = renderWithMessages(
    await pageAt("ali", foundPeople({ ...alice, viewerFollowsUser: true })),
  );
  await press("Unfollow Alice");
  expect(router.refresh).not.toHaveBeenCalled();
  unmount();
  expect(router.refresh).toHaveBeenCalledOnce();

  await act(async () =>
    vi.mocked(toast.add).mock.calls[0][0].actionProps?.onClick?.({} as never),
  );

  expect(followUser).toHaveBeenCalledExactlyOnceWith("me", "alice");
  expect(router.refresh).toHaveBeenCalledTimes(2);
});

it("loads more of the search that is shown while another text stands in the box", async () => {
  await openAli();
  type("bob");

  readSearchUsers.mockResolvedValueOnce(found("alina", "Alina"));
  await press("Load More");

  expect(readSearchUsers).toHaveBeenCalledExactlyOnceWith({
    input: { query: "ali" },
    first: 20,
    after: "cursor-ali",
  });
  expect(searchBox()).toHaveValue("bob");
});

it.each([
  { kind: "failed", text: "Something went wrong" },
  { kind: "signIn", text: "Sign in, then try again." },
] as const)("says at the end of the results why Load More did not work: $kind", async ({ kind, text }) => {
  await openAli();
  readSearchUsers.mockResolvedValueOnce({ kind });

  await press("Load More");

  const alert = screen.getByRole("alert");
  expect(alert).toHaveTextContent(text);
  expect(screen.getByText("Alice").compareDocumentPosition(alert)).toBe(
    Node.DOCUMENT_POSITION_FOLLOWING,
  );
  expect(screen.queryByRole("button", { name: "Load More" })).not.toBeInTheDocument();
});

it("tries again once at a time, and then goes on from the last person already there", async () => {
  const firstPage = found("alice", "Alice", "cursor-ali");
  firstPage.data.edges.push(...found("ann", "Ann").data.edges);
  renderWithMessages(await pageAt("ali", firstPage));
  readSearchUsers.mockResolvedValueOnce(FAILED);
  await press("Load More");
  const answer = Promise.withResolvers<SearchAnswer>();
  readSearchUsers.mockReturnValueOnce(answer.promise);
  const retry = screen.getByRole("button", { name: "Try again" });
  retry.focus();

  await press("Try again");
  await press("Try again");

  expect(retry).toHaveAttribute("aria-busy", "true");
  expect(screen.getByRole("alert")).toBeEmptyDOMElement();
  expect(readSearchUsers).toHaveBeenCalledTimes(2);

  await act(async () => answer.resolve(found("alina", "Alina", "cursor-alina")));

  expect(screen.getByText("Alina")).toBeInTheDocument();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Load More" })).toBeInTheDocument();
  expect(document.activeElement).toHaveTextContent(/^Ann@ann$/);
});

it.each([
  { where: "on Load More", from: "Load More", to: "Try again", mode: "production", Mode: Fragment },
  { where: "on Load More", from: "Load More", to: "Try again", mode: "Strict Mode", Mode: StrictMode },
  { where: "somewhere else", from: "Search", to: "Search", mode: "Strict Mode", Mode: StrictMode },
])("keeps the focus of a person who is $where when Load More fails, in $mode", async ({ from, to, Mode }) => {
  renderWithMessages(<Mode>{await pageAt("ali", found("alice", "Alice", "cursor-ali"))}</Mode>);
  readSearchUsers.mockResolvedValueOnce(FAILED);
  screen.getByRole("button", { name: from }).focus();

  await press("Load More");

  expect(screen.getByRole("button", { name: to })).toHaveFocus();
});

it("keeps the focus on Load More while and after more results load", async () => {
  const answer = Promise.withResolvers<SearchAnswer>();
  await openAli();
  readSearchUsers.mockReturnValueOnce(answer.promise);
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

it.each([
  { where: "on Load More", from: "Load More", to: /^Ann@ann$/ },
  { where: "somewhere else", from: "Search", to: /^Search$/ },
])("keeps the place of a person who is $where when the last results arrive", async ({ from, to }) => {
  const firstPage = found("alice", "Alice", "cursor-ali");
  firstPage.data.edges.push(...found("ann", "Ann").data.edges);
  renderWithMessages(await pageAt("ali", firstPage));
  readSearchUsers.mockResolvedValueOnce(found("alina", "Alina"));
  screen.getByRole("button", { name: from }).focus();

  await press("Load More");

  expect(screen.getByText("Alina")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Load More" })).not.toBeInTheDocument();
  expect(document.activeElement).toHaveTextContent(to);
});

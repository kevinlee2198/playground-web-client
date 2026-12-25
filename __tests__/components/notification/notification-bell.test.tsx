import { act, fireEvent, screen, within } from "@testing-library/react";
import type { ComponentProps } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { NotificationsQuery } from "@/app/api/read/notifications/notifications.generated";
import type { ReadResult } from "@/lib/graphql/read-for";
import type { FollowRequestReceivedNotification, Notification } from "@/lib/types/notification";
import { ErrorPage } from "../../helpers/error-page";
import { renderWithMessages } from "../../helpers/render-with-messages";

type Read = ReadResult<NotificationsQuery["notifications"]>;

const {
  session,
  useSession,
  readCurrentUser,
  readNotifications,
  markNotificationsAsRead,
  useNotificationSubscription,
  approveFollowRequest,
  toast,
} = vi.hoisted(() => ({
  session: { subject: "a", user: { name: "Test User" } },
  useSession: vi.fn(),
  readCurrentUser: vi.fn(),
  readNotifications: vi.fn<(variables: object) => Promise<Read>>(),
  markNotificationsAsRead: vi.fn(),
  useNotificationSubscription:
    vi.fn<(options: { onNotification: (notification: Notification) => void }) => void>(),
  approveFollowRequest: vi.fn(),
  toast: { add: vi.fn() },
}));

vi.mock("@/lib/auth-client", () => ({ useSession }));
vi.mock("@/lib/who-is-here", () => ({ recheck: vi.fn() }));
vi.mock("@/app/api/read/current-user/read-current-user", () => ({ readCurrentUser }));
vi.mock("@/hooks/use-notification-subscription", () => ({ useNotificationSubscription }));
vi.mock("@/i18n/navigation", () => ({
  usePathname: () => "/",
  Link: ({ children, ...props }: ComponentProps<"a">) => <a {...props}>{children}</a>,
}));
vi.mock("@/app/api/read/notifications/read-notifications", () => ({ readNotifications }));
vi.mock("@/components/notification/actions", () => ({ markNotificationsAsRead }));
vi.mock("@/components/profile/follow-request-actions", () => ({
  approveFollowRequest,
  declineFollowRequest: vi.fn(),
}));
vi.mock("@/components/ui/toast", () => ({ toast }));
vi.mock("@/components/auth/auth-button", () => ({ default: () => null }));
vi.mock("@/components/search/navbar-search", () => ({ NavbarSearch: () => null }));
vi.mock("@/components/search/mobile-search-overlay", () => ({ MobileSearchOverlay: () => null }));

import { CurrentUserProvider } from "@/components/auth/current-user";
import { NotificationBell } from "@/components/notification/notification-bell";
import { Navbar } from "@/components/playground/navbar";

const POLL_INTERVAL = 5 * 60 * 1000;

function followRequest(id: string, displayName: string): FollowRequestReceivedNotification {
  return {
    __typename: "FollowRequestReceivedNotification",
    id,
    isRead: false,
    createdDate: new Date().toISOString(),
    requester: { id: `user-${id}`, username: id, displayName },
    followRequest: { id: `request-${id}` },
  };
}

const alice = followRequest("alice", "Alice");
const bob = followRequest("bob", "Bob");
const FAILED: Read = { kind: "failed" };

function loaded(
  nodes: FollowRequestReceivedNotification[],
  endCursor: string | null = null,
): Read {
  return {
    kind: "loaded",
    data: {
      edges: nodes.map((node) => ({ node })),
      pageInfo: { hasNextPage: endCursor !== null, endCursor },
    },
  };
}

function noAnswer() {
  return Promise.reject(new TypeError("Failed to fetch"));
}

async function settle(milliseconds = 0) {
  await act(() => vi.advanceTimersByTimeAsync(milliseconds));
}

async function renderPage() {
  renderWithMessages(
    <ErrorPage>
      <input aria-label="Message" />
      <NotificationBell />
    </ErrorPage>,
  );
  fireEvent.change(screen.getByLabelText("Message"), { target: { value: "half a sentence" } });
  await settle();
}

function bell() {
  return screen.getByRole("button", { name: /Notifications/ });
}

async function pressBell() {
  fireEvent.click(bell());
  await settle();
}

async function press(name: string) {
  fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name }));
  await settle();
}

async function arrive(notification: Notification) {
  act(() => useNotificationSubscription.mock.lastCall?.[0].onNotification(notification));
  await settle();
}

function expectPageKept() {
  expect(screen.queryByText("Error page")).not.toBeInTheDocument();
  expect(screen.getByLabelText("Message")).toHaveValue("half a sentence");
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers();
  Object.assign(session, { subject: "a", user: { name: "Test User" } });
  useSession.mockReturnValue({ data: session });
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("NotificationBell when no answer comes", () => {
  it("keeps the page when the first load gets no answer", async () => {
    readNotifications.mockResolvedValue(FAILED);

    await renderPage();

    expectPageKept();
    expect(bell()).toHaveTextContent(/^Notifications$/);
    expect(toast.add).not.toHaveBeenCalled();
  });

  it("keeps the page and the count when the five-minute load gets no answer, and loads again after five more", async () => {
    readNotifications.mockResolvedValueOnce(loaded([alice]));
    await renderPage();
    readNotifications.mockResolvedValueOnce(FAILED);

    await settle(POLL_INTERVAL);

    expect(readNotifications).toHaveBeenCalledTimes(2);
    expectPageKept();
    expect(bell()).toHaveTextContent("1");
    expect(toast.add).not.toHaveBeenCalled();

    readNotifications.mockResolvedValueOnce(loaded([bob, alice]));
    await settle(POLL_INTERVAL);

    expect(bell()).toHaveTextContent("2");
  });

  it.each<Read>([FAILED, { kind: "signIn" }])(
    "offers Try again in the list when the load after a press ends in $kind",
    async (answer) => {
      readNotifications.mockResolvedValueOnce(loaded([]));
      await renderPage();
      readNotifications.mockResolvedValueOnce(answer);

      await pressBell();

      expectPageKept();
      expect(screen.getByText("Something went wrong")).toBeInTheDocument();
      expect(screen.queryByText("All caught up.")).not.toBeInTheDocument();

      readNotifications.mockResolvedValueOnce(loaded([alice]));
      await press("Try again");

      expect(screen.getByText("Alice")).toBeInTheDocument();
      expect(screen.queryByText("Something went wrong")).not.toBeInTheDocument();
    },
  );

  it("keeps the entries when the load after a press gets no answer, and Try again reads the list again", async () => {
    readNotifications.mockResolvedValueOnce(loaded([alice]));
    await renderPage();
    readNotifications.mockResolvedValueOnce(FAILED);

    await pressBell();

    expectPageKept();
    expect(screen.getByText("Alice")).toBeInTheDocument();
    expect(screen.getByText("Something went wrong")).toBeInTheDocument();

    readNotifications.mockResolvedValueOnce(loaded([bob, alice]));
    await press("Try again");

    expect(screen.getByText("Bob")).toBeInTheDocument();
    expect(screen.queryByText("Something went wrong")).not.toBeInTheDocument();
  });

  it("shows no failure when the load after a press succeeds and only the one before it failed", async () => {
    const first = Promise.withResolvers<Read>();
    const second = Promise.withResolvers<Read>();
    readNotifications.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    await renderPage();
    await pressBell();

    first.resolve(FAILED);
    await settle();
    second.resolve(loaded([alice]));
    await settle();

    expectPageKept();
    expect(screen.getByText("Alice")).toBeInTheDocument();
    expect(screen.queryByText("Something went wrong")).not.toBeInTheDocument();
  });

  it("keeps the entries when Load more gets no answer, and Try again adds the next ones", async () => {
    readNotifications.mockResolvedValue(loaded([alice], "cursor-1"));
    await renderPage();
    await pressBell();
    readNotifications.mockResolvedValueOnce(FAILED);

    await press("Load More");

    expectPageKept();
    expect(screen.getByText("Alice")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong");

    readNotifications.mockResolvedValueOnce(loaded([bob]));
    await press("Try again");

    expect(readNotifications).toHaveBeenLastCalledWith({ first: 10, after: "cursor-1" });
    expect(screen.getByText("Alice")).toBeInTheDocument();
    expect(screen.getByText("Bob")).toBeInTheDocument();
    expect(screen.queryByText("Something went wrong")).not.toBeInTheDocument();
  });

  it("keeps the focus on Try again while it loads more, then moves it to the last entry that was there", async () => {
    readNotifications.mockResolvedValue(loaded([alice], "cursor-1"));
    await renderPage();
    await pressBell();
    readNotifications.mockResolvedValueOnce(FAILED);
    await press("Load More");
    const answer = Promise.withResolvers<Read>();
    readNotifications.mockReturnValueOnce(answer.promise);
    const tryAgain = screen.getByRole("button", { name: "Try again" });
    tryAgain.focus();

    await press("Try again");
    expect(tryAgain).toHaveFocus();
    expect(tryAgain).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("alert")).toBeEmptyDOMElement();

    answer.resolve(loaded([bob], "cursor-2"));
    await settle();
    expect(document.activeElement).toContainElement(screen.getByText("Alice"));
    expect(document.activeElement).not.toContainElement(screen.getByText("Bob"));
    expect(screen.getByRole("button", { name: "Load More" })).toBeEnabled();
  });

  it("keeps the entries and Try again in place while the list is read again after a failure", async () => {
    readNotifications.mockResolvedValueOnce(loaded([alice]));
    await renderPage();
    readNotifications.mockResolvedValueOnce(FAILED);
    await pressBell();
    readNotifications.mockReturnValueOnce(new Promise(() => {}));

    await press("Try again");

    expect(screen.getByText("Alice")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try again" })).toHaveAttribute("aria-busy", "true");
    expect(readNotifications).toHaveBeenCalledTimes(3);
  });

  it("keeps the focus on Load More while it loads, then moves it to Try again when no answer comes", async () => {
    readNotifications.mockResolvedValue(loaded([alice], "cursor-1"));
    await renderPage();
    await pressBell();
    const answer = Promise.withResolvers<Read>();
    readNotifications.mockReturnValueOnce(answer.promise);
    const loadMore = screen.getByRole("button", { name: "Load More" });
    loadMore.focus();

    await press("Load More");
    expect(loadMore).toHaveAttribute("aria-disabled", "true");
    expect(loadMore).toBeEnabled();
    expect(loadMore).toHaveFocus();

    answer.resolve(FAILED);
    await settle();
    expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong");
    expect(screen.getByRole("button", { name: "Try again" })).toHaveFocus();
  });

  it("leaves the focus alone when a five-minute load fails", async () => {
    readNotifications.mockResolvedValue(loaded([alice]));
    await renderPage();
    await pressBell();
    const answer = Promise.withResolvers<Read>();
    readNotifications.mockReturnValueOnce(answer.promise);
    await settle(POLL_INTERVAL);
    act(() => (document.activeElement as HTMLElement).blur());
    expect(document.body).toHaveFocus();

    answer.resolve(FAILED);
    await settle();

    expect(screen.getByRole("button", { name: "Try again" })).not.toHaveFocus();
  });

  it("keeps the focus on Try again when a five-minute load fails after Load More did", async () => {
    readNotifications.mockResolvedValue(loaded([alice], "cursor-1"));
    await renderPage();
    await pressBell();
    readNotifications.mockResolvedValue(FAILED);
    screen.getByRole("button", { name: "Load More" }).focus();
    await press("Load More");

    await settle(POLL_INTERVAL);

    expect(screen.getByRole("button", { name: "Try again" })).toHaveFocus();
  });

  it("does not show an earlier failure while the list opens again", async () => {
    readNotifications.mockResolvedValue(loaded([alice], "cursor-1"));
    await renderPage();
    await pressBell();
    readNotifications.mockResolvedValueOnce(FAILED);
    await press("Load More");
    await pressBell();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    readNotifications.mockReturnValueOnce(new Promise(() => {}));

    await pressBell();

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
  });

  it("moves the focus from Load More to the last entry that was there when the last entries arrive", async () => {
    readNotifications.mockResolvedValue(loaded([alice], "cursor-1"));
    await renderPage();
    await pressBell();
    readNotifications.mockResolvedValueOnce(loaded([bob]));
    screen.getByRole("button", { name: "Load More" }).focus();

    await press("Load More");

    expect(screen.getByText("Bob")).toBeInTheDocument();
    expect(document.activeElement).toContainElement(screen.getByText("Alice"));
    expect(document.activeElement).not.toContainElement(screen.getByText("Bob"));
  });

  it("keeps the entries and the focus on one of them while and after the five-minute load reads the open list again", async () => {
    readNotifications.mockResolvedValue(loaded([alice]));
    await renderPage();
    await pressBell();
    const answer = Promise.withResolvers<Read>();
    readNotifications.mockReturnValueOnce(answer.promise);
    const approve = screen.getByRole("button", { name: "Approve Alice" });
    approve.focus();

    await settle(POLL_INTERVAL);
    expect(readNotifications).toHaveBeenCalledTimes(3);
    expect(approve).toHaveFocus();

    answer.resolve(loaded([bob, alice]));
    await settle();
    expect(screen.getByText("Bob")).toBeInTheDocument();
    expect(approve).toHaveFocus();
  });

  it("announces a five-minute load that gets no answer while the list is open", async () => {
    readNotifications.mockResolvedValue(loaded([]));
    await renderPage();
    await pressBell();
    readNotifications.mockResolvedValueOnce(FAILED);

    await settle(POLL_INTERVAL);

    expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong");
  });

  it("shows an entry as unread again when marking it read gets no answer, and can mark it later", async () => {
    readNotifications.mockResolvedValue(loaded([alice]));
    markNotificationsAsRead.mockImplementation(noAnswer);
    await renderPage();
    await pressBell();

    await press("Mark all read");

    expectPageKept();
    expect(bell()).toHaveTextContent("1");

    fireEvent.click(screen.getByText("Follow Request"));
    await settle();

    expect(markNotificationsAsRead).toHaveBeenCalledTimes(2);
    expect(bell()).toHaveTextContent("1");

    markNotificationsAsRead.mockResolvedValue({ success: true, notifications: [] });
    await press("Mark all read");

    expect(markNotificationsAsRead).toHaveBeenCalledTimes(3);
    expect(bell()).toHaveTextContent(/^Notifications$/);
  });

  it("keeps the page and the buttons when approving a follow request gets no answer", async () => {
    readNotifications.mockResolvedValue(loaded([alice]));
    approveFollowRequest.mockImplementation(noAnswer);
    await renderPage();
    await pressBell();

    await press("Approve Alice");

    expectPageKept();
    expect(screen.getByRole("button", { name: "Approve Alice" })).toBeEnabled();
    expect(toast.add).toHaveBeenCalledExactlyOnceWith({
      title: "Failed to approve request",
      type: "error",
    });
  });
});

describe("NotificationBell when answers overlap", () => {
  it("leaves out an older answer that arrives after a newer one", async () => {
    const older = Promise.withResolvers<Read>();
    readNotifications.mockReturnValueOnce(older.promise).mockResolvedValueOnce(loaded([bob]));
    await renderPage();
    await pressBell();
    expect(screen.getByText("Bob")).toBeInTheDocument();

    older.resolve(loaded([alice]));
    await settle();

    expect(screen.getByText("Bob")).toBeInTheDocument();
    expect(screen.queryByText("Alice")).not.toBeInTheDocument();
  });

  it("leaves out Load More when the list was read again meanwhile", async () => {
    const more = Promise.withResolvers<Read>();
    readNotifications.mockResolvedValue(loaded([alice], "cursor-1"));
    await renderPage();
    await pressBell();
    readNotifications.mockReturnValueOnce(more.promise);
    await press("Load More");
    await settle(POLL_INTERVAL);

    more.resolve(loaded([bob]));
    await settle();

    expect(screen.getByText("Alice")).toBeInTheDocument();
    expect(screen.queryByText("Bob")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Load More" })).toBeEnabled();
  });

  it("reads as many entries again as it shows, and keeps the focus on a later one", async () => {
    const firstPage = Array.from({ length: 10 }, (_, i) => followRequest(`early${i}`, `Early ${i}`));
    readNotifications.mockResolvedValue(loaded(firstPage, "cursor-1"));
    await renderPage();
    await pressBell();
    readNotifications.mockResolvedValueOnce(loaded([alice, bob], "cursor-2"));
    await press("Load More");
    const approve = screen.getByRole("button", { name: "Approve Bob" });
    approve.focus();
    const [, ...stillThere] = firstPage;
    readNotifications.mockResolvedValueOnce(loaded([...stillThere, alice, bob], "cursor-3"));

    await settle(POLL_INTERVAL);

    expect(readNotifications).toHaveBeenLastCalledWith({ first: 12 });
    expect(approve).toHaveFocus();
    expect(screen.queryByText("Early 0")).not.toBeInTheDocument();
    expect(bell()).toHaveTextContent("11");

    await press("Load More");

    expect(readNotifications).toHaveBeenLastCalledWith({ first: 10, after: "cursor-3" });
  });

  it.each([
    ["one entry was", "Follow Request"],
    ["all entries were", "Mark all read"],
  ])("reads again when %s marked as read while the list was read", async (_which, pressed) => {
    const older = Promise.withResolvers<Read>();
    readNotifications.mockResolvedValueOnce(loaded([alice]));
    markNotificationsAsRead.mockResolvedValue({ success: true, notifications: [] });
    await renderPage();
    readNotifications.mockReturnValueOnce(older.promise);
    await pressBell();
    fireEvent.click(screen.getByText(pressed));
    await settle();
    readNotifications.mockReturnValueOnce(new Promise(() => {}));

    older.resolve(loaded([alice]));
    await settle();

    expect(readNotifications).toHaveBeenCalledTimes(3);
    expect(bell()).toHaveTextContent(/^Notifications$/);
  });

  it("keeps an entry as read when the list is read while it is being marked", async () => {
    const marked = Promise.withResolvers<object>();
    readNotifications.mockResolvedValue(loaded([alice]));
    markNotificationsAsRead.mockReturnValueOnce(marked.promise);
    await renderPage();
    await pressBell();
    await press("Mark all read");

    await settle(POLL_INTERVAL);
    expect(readNotifications).toHaveBeenCalledTimes(3);
    expect(bell()).toHaveTextContent(/^Notifications$/);

    marked.resolve({ success: true, notifications: [] });
    await settle();
    expect(bell()).toHaveTextContent(/^Notifications$/);
  });

  it("reads again when an entry arrived while the list was read", async () => {
    const older = Promise.withResolvers<Read>();
    readNotifications.mockResolvedValueOnce(loaded([alice]));
    await renderPage();
    readNotifications.mockReturnValueOnce(older.promise);
    await pressBell();
    await arrive(bob);
    readNotifications.mockResolvedValueOnce(loaded([bob, alice]));

    older.resolve(loaded([alice]));
    await settle();

    expect(readNotifications).toHaveBeenCalledTimes(3);
    expect(screen.getByText("Bob")).toBeInTheDocument();
  });
});

it.each([
  ["is held", () => new Promise<Read>(() => {})],
  ["fails", async () => FAILED],
])("shows another person nothing of the person before when their read %s", async (_how, answer) => {
  readNotifications.mockResolvedValue(loaded([alice]));
  const view = renderWithMessages(<Navbar />);
  await pressBell();
  expect(bell()).toHaveTextContent("1");
  expect(screen.getByText("Alice")).toBeInTheDocument();
  readNotifications.mockImplementation(answer);

  Object.assign(session, { subject: "b", user: { name: "Bob" } });
  view.rerender(<Navbar />);
  await settle();

  expect(bell()).toHaveTextContent(/^Notifications$/);
  expect(screen.queryByText("Alice")).not.toBeInTheDocument();
  await pressBell();
  expect(screen.getByRole("dialog")).toBeInTheDocument();
  expect(screen.queryByText("Alice")).not.toBeInTheDocument();
});

it("reads nothing for a visitor", async () => {
  useSession.mockReturnValue({ data: null });
  readCurrentUser.mockResolvedValue(FAILED);
  readNotifications.mockResolvedValue(FAILED);

  renderWithMessages(
    <CurrentUserProvider>
      <Navbar />
    </CurrentUserProvider>,
  );
  await settle();

  expect(readCurrentUser).not.toHaveBeenCalled();
  expect(readNotifications).not.toHaveBeenCalled();
});

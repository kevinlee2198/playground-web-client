import { act, fireEvent, screen, within } from "@testing-library/react";
import type { ComponentProps } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type {
  FetchNotificationsResult,
  FollowRequestReceivedNotification,
  Notification,
} from "@/lib/types/notification";
import { ErrorPage } from "../../helpers/error-page";
import { renderWithMessages } from "../../helpers/render-with-messages";

const { session, fetchNotifications, markNotificationsAsRead, approveFollowRequest, toast } =
  vi.hoisted(() => ({
    session: { user: { name: "Test User" } },
    fetchNotifications: vi.fn(),
    markNotificationsAsRead: vi.fn(),
    approveFollowRequest: vi.fn(),
    toast: { add: vi.fn() },
  }));

vi.mock("@/lib/auth-client", () => ({
  useSession: () => ({ data: session }),
}));
vi.mock("@/hooks/use-notification-subscription", () => ({
  useNotificationSubscription: vi.fn(),
}));
vi.mock("@/i18n/navigation", () => ({
  usePathname: () => "/",
  Link: ({ children, ...props }: ComponentProps<"a">) => <a {...props}>{children}</a>,
}));
vi.mock("@/components/notification/actions", () => ({
  fetchNotifications,
  markNotificationsAsRead,
}));
vi.mock("@/components/profile/follow-request-actions", () => ({
  approveFollowRequest,
  declineFollowRequest: vi.fn(),
}));
vi.mock("@/components/ui/toast", () => ({ toast }));

import { NotificationBell } from "@/components/notification/notification-bell";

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

function loaded(nodes: Notification[], endCursor: string | null = null): FetchNotificationsResult {
  return {
    success: true,
    edges: nodes.map((node) => ({ cursor: node.id, node })),
    pageInfo: { hasNextPage: endCursor !== null, endCursor },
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

function expectPageKept() {
  expect(screen.queryByText("Error page")).not.toBeInTheDocument();
  expect(screen.getByLabelText("Message")).toHaveValue("half a sentence");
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

describe("NotificationBell when no answer comes", () => {
  it("keeps the page when the first load gets no answer", async () => {
    fetchNotifications.mockImplementation(noAnswer);

    await renderPage();

    expectPageKept();
    expect(bell()).toHaveTextContent(/^Notifications$/);
    expect(toast.add).not.toHaveBeenCalled();
  });

  it("keeps the page and the count when the five-minute load gets no answer, and loads again after five more", async () => {
    fetchNotifications.mockResolvedValueOnce(loaded([alice]));
    await renderPage();
    fetchNotifications.mockImplementationOnce(noAnswer);

    await settle(POLL_INTERVAL);

    expect(fetchNotifications).toHaveBeenCalledTimes(2);
    expectPageKept();
    expect(bell()).toHaveTextContent("1");
    expect(toast.add).not.toHaveBeenCalled();

    fetchNotifications.mockResolvedValueOnce(loaded([bob, alice]));
    await settle(POLL_INTERVAL);

    expect(bell()).toHaveTextContent("2");
  });

  it("offers Try again in the list when the load after a press gets no answer", async () => {
    fetchNotifications.mockResolvedValueOnce(loaded([]));
    await renderPage();
    fetchNotifications.mockImplementationOnce(noAnswer);

    await pressBell();

    expectPageKept();
    expect(screen.getByText("Failed to load notifications")).toBeInTheDocument();
    expect(screen.queryByText("All caught up.")).not.toBeInTheDocument();

    fetchNotifications.mockResolvedValueOnce(loaded([alice]));
    await press("Try again");

    expect(screen.getByText("Alice")).toBeInTheDocument();
    expect(screen.queryByText("Failed to load notifications")).not.toBeInTheDocument();
  });

  it("keeps the entries when the load after a press gets no answer, and Try again reads the list again", async () => {
    fetchNotifications.mockResolvedValueOnce(loaded([alice]));
    await renderPage();
    fetchNotifications.mockImplementationOnce(noAnswer);

    await pressBell();

    expectPageKept();
    expect(screen.getByText("Alice")).toBeInTheDocument();
    expect(screen.getByText("Failed to load notifications")).toBeInTheDocument();

    fetchNotifications.mockResolvedValueOnce(loaded([bob, alice]));
    await press("Try again");

    expect(screen.getByText("Bob")).toBeInTheDocument();
    expect(screen.queryByText("Failed to load notifications")).not.toBeInTheDocument();
  });

  it("shows no failure when the load after a press succeeds and only the one before it failed", async () => {
    const first = Promise.withResolvers<FetchNotificationsResult>();
    const second = Promise.withResolvers<FetchNotificationsResult>();
    fetchNotifications.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    await renderPage();
    await pressBell();

    first.reject(new TypeError("Failed to fetch"));
    await settle();
    second.resolve(loaded([alice]));
    await settle();

    expectPageKept();
    expect(screen.getByText("Alice")).toBeInTheDocument();
    expect(screen.queryByText("Failed to load notifications")).not.toBeInTheDocument();
  });

  it("keeps the entries when Load more gets no answer, and Try again adds the next ones", async () => {
    fetchNotifications.mockResolvedValue(loaded([alice], "cursor-1"));
    await renderPage();
    await pressBell();
    fetchNotifications.mockImplementationOnce(noAnswer);

    await press("Load More");

    expectPageKept();
    expect(screen.getByText("Alice")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Failed to load notifications");

    fetchNotifications.mockResolvedValueOnce(loaded([bob]));
    await press("Try again");

    expect(fetchNotifications).toHaveBeenLastCalledWith(10, "cursor-1");
    expect(screen.getByText("Alice")).toBeInTheDocument();
    expect(screen.getByText("Bob")).toBeInTheDocument();
    expect(screen.queryByText("Failed to load notifications")).not.toBeInTheDocument();
  });

  it("keeps the focus on the button when Try again loads more, so that Enter cannot mark everything read", async () => {
    fetchNotifications.mockResolvedValue(loaded([alice], "cursor-1"));
    await renderPage();
    await pressBell();
    fetchNotifications.mockImplementationOnce(noAnswer);
    await press("Load More");
    const answer = Promise.withResolvers<FetchNotificationsResult>();
    fetchNotifications.mockReturnValueOnce(answer.promise);
    const tryAgain = screen.getByRole("button", { name: "Try again" });
    tryAgain.focus();

    await press("Try again");
    expect(tryAgain).toHaveFocus();
    expect(tryAgain).toHaveAttribute("aria-disabled", "true");

    answer.resolve(loaded([bob], "cursor-2"));
    await settle();
    expect(tryAgain).toHaveFocus();
    expect(tryAgain).toHaveTextContent("Load More");
  });

  it("moves the focus to the title when Load More brings the last entries, so that Enter cannot mark everything read", async () => {
    fetchNotifications.mockResolvedValue(loaded([alice], "cursor-1"));
    await renderPage();
    await pressBell();
    fetchNotifications.mockResolvedValueOnce(loaded([bob]));
    screen.getByRole("button", { name: "Load More" }).focus();

    await press("Load More");

    expect(screen.getByText("Bob")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Notifications" })).toHaveFocus();
  });

  it("announces a five-minute load that gets no answer while the list is open", async () => {
    fetchNotifications.mockResolvedValue(loaded([]));
    await renderPage();
    await pressBell();
    fetchNotifications.mockImplementationOnce(noAnswer);

    await settle(POLL_INTERVAL);

    expect(screen.getByRole("alert")).toHaveTextContent("Failed to load notifications");
  });

  it("shows an entry as unread again when marking it read gets no answer, and can mark it later", async () => {
    fetchNotifications.mockResolvedValue(loaded([alice]));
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
    fetchNotifications.mockResolvedValue(loaded([alice]));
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

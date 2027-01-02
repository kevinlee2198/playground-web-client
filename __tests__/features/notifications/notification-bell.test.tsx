import { act, fireEvent, screen, within } from "@testing-library/react";
import type { ComponentProps } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { NotificationsQuery } from "@/features/notifications/reads/notifications.generated";
import type { NotificationEntryFragment } from "@/features/notifications/notification-item.generated";
import type { useNotificationEvents as UseNotificationEvents } from "@/features/notifications/use-notification-events";
import type { Outcome, Owner } from "@/lib/graphql/change";
import type { ReadResult } from "@/lib/graphql/read-for";
import { ErrorPage } from "../../helpers/error-page";
import { GamesChange } from "@/graphql/enums.generated";
import { renderWithMessages } from "../../helpers/render-with-messages";

type Read = ReadResult<NotificationsQuery["notifications"]>;
type Marked = Outcome<unknown, never>;

const {
  session,
  useSession,
  readCurrentUser,
  readNotifications,
  markNotificationsRead,
  useNotificationEvents,
  approveFollowRequest,
  toast,
} = vi.hoisted(() => ({
  session: { subject: "a", user: { name: "Test User" }, session: { id: "1" } },
  useSession: vi.fn(),
  readCurrentUser: vi.fn(),
  readNotifications: vi.fn<(variables: object) => Promise<Read>>(),
  markNotificationsRead: vi.fn<(owner: Owner, upTo: string) => Promise<Marked>>(),
  useNotificationEvents: vi.fn<typeof UseNotificationEvents>(),
  approveFollowRequest: vi.fn(),
  toast: { add: vi.fn() },
}));

vi.mock("@/lib/auth-client", () => ({ useSession }));
vi.mock("@/lib/who-is-here", () => ({ recheck: vi.fn() }));
vi.mock("@/components/auth/reads/read-current-user", () => ({ readCurrentUser }));
vi.mock("@/features/notifications/use-notification-events", () => ({ useNotificationEvents }));
vi.mock("@/i18n/navigation", () => ({
  usePathname: () => "/",
  Link: ({
    children,
    onNavigate,
    ...props
  }: ComponentProps<"a"> & { onNavigate?: () => void }) => (
    <a {...props} onClick={onNavigate}>
      {children}
    </a>
  ),
}));
vi.mock("@/features/notifications/reads/read-notifications", () => ({ readNotifications }));
vi.mock("@/features/notifications/actions", () => ({ markNotificationsRead }));
vi.mock("@/features/people/actions", () => ({
  approveFollowRequest,
  declineFollowRequest: vi.fn(),
}));
vi.mock("@/components/ui/toast", () => ({ toast }));
vi.mock("@/features/navigation/auth-button", () => ({ default: () => null }));
vi.mock("@/features/search/navbar-search", () => ({ NavbarSearch: () => null }));
vi.mock("@/features/search/mobile-search-overlay", () => ({ MobileSearchOverlay: () => null }));

import { CurrentUserProvider } from "@/components/auth/current-user";
import { NotificationBell } from "@/features/notifications/notification-bell";
import { Navbar } from "@/features/navigation/navbar";

const TEN_MINUTES = 10 * 60_000;

function followRequest(
  id: string,
  displayName: string,
  createdDate = "2026-12-26T09:00:00.123456Z",
): NotificationEntryFragment {
  return {
    __typename: "FollowRequestReceivedNotification",
    id,
    isRead: false,
    createdDate,
    requester: { username: id, displayName },
    followRequest: { id: `request-${id}` },
  };
}

const alice = followRequest("alice", "Alice");
const bob = followRequest("bob", "Bob", "2026-12-26T09:00:00.123789Z");
const carol = followRequest("carol", "Carol", "2026-12-26T10:00:00.000001Z");
const FAILED: Read = { kind: "failed" };
const WORKED: Marked = { kind: "worked", data: {} };

function read(notification: NotificationEntryFragment): NotificationEntryFragment {
  return { ...notification, isRead: true };
}

function loaded(
  nodes: NotificationEntryFragment[],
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

function events() {
  return useNotificationEvents.mock.lastCall![0];
}

async function start() {
  act(() => events().onStart());
  await settle();
}

function count(unreadCount: number) {
  act(() => events().onUnreadCount(unreadCount));
}

async function arrive(notification: NotificationEntryFragment) {
  act(() => events().onArrived(notification));
  await settle();
}

function shownEntries() {
  return screen
    .getAllByRole("link")
    .map((entry) => [
      entry.querySelector("strong")?.textContent,
      within(entry).queryByText("New") ? "new" : "seen",
    ]);
}

function marked() {
  return markNotificationsRead.mock.calls.map(([, upTo]) => upTo);
}

function lookAtTab(visibility: DocumentVisibilityState) {
  vi.spyOn(document, "visibilityState", "get").mockReturnValue(visibility);
  fireEvent(document, new Event("visibilitychange"));
}

function expectPageKept() {
  expect(screen.queryByText("Error page")).not.toBeInTheDocument();
  expect(screen.getByLabelText("Message")).toHaveValue("half a sentence");
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers();
  Object.assign(session, { subject: "a", user: { name: "Test User" }, session: { id: "1" } });
  useSession.mockReturnValue({ data: session });
  markNotificationsRead.mockResolvedValue(WORKED);
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("the number on the bell", () => {
  it.each([
    [0, "", "Notifications"],
    [1, "1", "Notifications, 1 new"],
    [9, "9", "Notifications, 9 new"],
    [10, "9+", "Notifications, 9+ new"],
  ])("for %i unread it shows %j and is called %j", async (unread, shown, name) => {
    await renderPage();

    count(unread);

    expect(bell()).toHaveAccessibleName(name);
    expect(bell().querySelector("[aria-hidden]:not(svg)")?.textContent ?? "").toBe(shown);
  });

  it("is the last event's, whatever the list holds, and is not there while the list is open", async () => {
    readNotifications.mockResolvedValue(loaded([alice, bob]));
    await renderPage();
    count(5);

    await pressBell();
    expect(screen.getByText("Alice")).toBeInTheDocument();
    expect(bell()).toHaveAccessibleName("Notifications");

    await pressBell();
    expect(bell()).toHaveAccessibleName("Notifications, 5 new");

    count(4);
    expect(bell()).toHaveAccessibleName("Notifications, 4 new");
  });
});

describe("when the list is read", () => {
  it("is not read before the bell is opened, whatever arrives", async () => {
    await renderPage();

    await start();
    count(1);
    await arrive(alice);
    await settle(TEN_MINUTES);

    expect(readNotifications).not.toHaveBeenCalled();
  });

  it("is read on opening, and again on a new start while it is open, but not for a new number or as time passes", async () => {
    readNotifications.mockResolvedValue(loaded([alice]));
    await renderPage();
    await pressBell();
    count(3);
    await settle(TEN_MINUTES);
    expect(readNotifications).toHaveBeenCalledExactlyOnceWith({ first: 10 });
    readNotifications.mockResolvedValue(loaded([bob]));

    await start();

    expect(readNotifications).toHaveBeenCalledTimes(2);
    expect(screen.getByText("Bob")).toBeInTheDocument();
    expect(screen.queryByText("Alice")).not.toBeInTheDocument();

    await pressBell();
    await start();
    expect(readNotifications).toHaveBeenCalledTimes(2);
  });

  it("shows only what the new answer brings when the bell is opened again", async () => {
    readNotifications.mockResolvedValueOnce(loaded([alice]));
    await renderPage();
    await pressBell();
    await pressBell();
    await arrive(bob);
    readNotifications.mockReturnValueOnce(new Promise(() => {}));

    await pressBell();

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.queryByText("Alice")).not.toBeInTheDocument();
    expect(screen.queryByText("Bob")).not.toBeInTheDocument();
  });
});

it("closes when a season is opened on the page of its own league", async () => {
  readNotifications.mockResolvedValue(
    loaded([
      {
        __typename: "GamesChangedNotification",
        id: "published",
        isRead: false,
        createdDate: "2026-12-26T09:00:00.123456Z",
        group: null,
        newSeries: null,
        season: { id: "season-1", name: "Season 1", league: { id: "league-1", name: "Metro" } },
        change: GamesChange.PUBLISHED,
        toDate: null,
        cancelReason: null,
        games: [],
      },
    ]),
  );
  await renderPage();
  await pressBell();

  fireEvent.click(screen.getByRole("link", { name: "Metro · Season 1" }));
  await settle();

  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

describe("opening the bell is reading", () => {
  it("marks everything up to the first entry once, with its date as the server sent it", async () => {
    readNotifications.mockResolvedValue(loaded([bob, alice], "cursor-1"));
    await renderPage();
    count(12);

    await pressBell();

    expect(markNotificationsRead).toHaveBeenCalledExactlyOnceWith(
      "a",
      "2026-12-26T09:00:00.123789Z",
    );
  });

  it("keeps what was new marked while the list is open, also when it is read again, but not the next time", async () => {
    readNotifications.mockResolvedValueOnce(loaded([bob, read(alice)]));
    await renderPage();
    await pressBell();
    expect(shownEntries()).toEqual([["Bob", "new"], ["Alice", "seen"]]);
    readNotifications.mockResolvedValue(loaded([read(bob), read(alice)]));

    await start();
    expect(shownEntries()).toEqual([["Bob", "new"], ["Alice", "seen"]]);

    await pressBell();
    await pressBell();
    expect(shownEntries()).toEqual([["Bob", "seen"], ["Alice", "seen"]]);
  });

  it.each<[string, Read]>([
    ["failed", FAILED],
    ["asks to sign in", { kind: "signIn" }],
  ])("marks nothing while the list %s, and the number is back after closing", async (_how, answer) => {
    readNotifications.mockResolvedValue(answer);
    await renderPage();
    count(3);

    await pressBell();
    await arrive(carol);
    await pressBell();

    expect(markNotificationsRead).not.toHaveBeenCalled();
    expect(bell()).toHaveAccessibleName("Notifications, 3 new");
  });

  it("marks nothing when the bell is closed before the list is there", async () => {
    const answer = Promise.withResolvers<Read>();
    readNotifications.mockReturnValueOnce(answer.promise);
    await renderPage();
    count(1);
    await pressBell();
    await pressBell();

    answer.resolve(loaded([alice]));
    await settle();

    expect(markNotificationsRead).not.toHaveBeenCalled();
  });

  it.each([
    ["nothing when all is read", 0, read(alice), []],
    ["what is behind Load More", 1, read(alice), [alice.createdDate]],
    ["a new entry although the last number known is 0", 0, alice, [alice.createdDate]],
  ])("marks %s", async (_what, unread, entry, dates) => {
    readNotifications.mockResolvedValue(loaded([entry]));
    await renderPage();
    count(unread);

    await pressBell();

    expect(marked()).toEqual(dates);
  });

  it("waits while nobody looks at the tab", async () => {
    readNotifications.mockResolvedValue(loaded([alice]));
    await renderPage();
    await pressBell();
    lookAtTab("hidden");

    await arrive(bob);
    readNotifications.mockResolvedValue(loaded([bob, read(alice)]));
    await start();
    expect(marked()).toEqual([alice.createdDate]);

    lookAtTab("visible");
    await settle();
    expect(marked()).toEqual([alice.createdDate, bob.createdDate]);
  });

  it("sends one request at a time, and then only the newest date", async () => {
    const first = Promise.withResolvers<Marked>();
    markNotificationsRead.mockReturnValueOnce(first.promise);
    readNotifications.mockResolvedValue(loaded([alice]));
    await renderPage();
    await pressBell();

    await arrive(bob);
    await arrive(carol);
    expect(marked()).toEqual([alice.createdDate]);

    first.resolve(WORKED);
    await settle();
    expect(marked()).toEqual([alice.createdDate, carol.createdDate]);
  });

  it.each<[string, () => Promise<Marked>]>([
    ["gets no answer", noAnswer],
    ["fails", async () => ({ kind: "failed" })],
  ])("says nothing when marking %s, and tries again when the list is read again", async (_how, answer) => {
    readNotifications.mockImplementation(async () => loaded([alice]));
    markNotificationsRead.mockImplementationOnce(answer);
    await renderPage();

    await pressBell();
    expectPageKept();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(toast.add).not.toHaveBeenCalled();

    await start();
    expect(marked()).toEqual([alice.createdDate, alice.createdDate]);
  });
});

describe("a notification that arrives while the list is open", () => {
  it("is on top as new and is marked, without reading the list again", async () => {
    readNotifications.mockResolvedValue(loaded([read(alice)]));
    await renderPage();
    await pressBell();

    await arrive(bob);

    expect(shownEntries()).toEqual([["Bob", "new"], ["Alice", "seen"]]);
    expect(marked()).toEqual([bob.createdDate]);
    expect(readNotifications).toHaveBeenCalledOnce();
  });

  it("is shown once when the list already has it", async () => {
    readNotifications.mockResolvedValue(loaded([alice]));
    await renderPage();
    await pressBell();

    await arrive(alice);

    expect(shownEntries()).toEqual([["Alice", "new"]]);
  });

  it.each([
    ["without it", [alice]],
    ["with it", [bob, alice]],
  ])("waits for the list while that loads, and is there once when the answer comes %s", async (_how, entries) => {
    const answer = Promise.withResolvers<Read>();
    readNotifications.mockReturnValueOnce(answer.promise);
    await renderPage();
    await pressBell();
    await arrive(bob);
    expect(screen.queryByText("Bob")).not.toBeInTheDocument();
    expect(screen.queryByText("All caught up.")).not.toBeInTheDocument();
    expect(marked()).toEqual([]);

    answer.resolve(loaded(entries));
    await settle();

    expect(shownEntries()).toEqual([["Bob", "new"], ["Alice", "new"]]);
    expect(marked()).toEqual([bob.createdDate]);
    expect(readNotifications).toHaveBeenCalledOnce();
  });

  it("stays on top when Load More adds older ones, and a new one of those is marked as new too", async () => {
    const dave = followRequest("dave", "Dave", "2026-12-25T09:00:00.000001Z");
    readNotifications.mockResolvedValueOnce(loaded([read(alice)], "cursor-1"));
    await renderPage();
    await pressBell();
    await arrive(bob);
    readNotifications.mockResolvedValueOnce(loaded([dave]));

    await press("Load More");

    expect(shownEntries()).toEqual([["Bob", "new"], ["Alice", "seen"], ["Dave", "new"]]);
    expect(marked().at(-1)).toBe(bob.createdDate);
  });

  it("goes when it was withdrawn before the list is read again, and what is newer is marked", async () => {
    readNotifications.mockResolvedValueOnce(loaded([alice]));
    await renderPage();
    await pressBell();
    await arrive(bob);
    readNotifications.mockResolvedValueOnce(loaded([carol, read(alice)]));

    await start();

    expect(shownEntries()).toEqual([["Carol", "new"], ["Alice", "new"]]);
    expect(marked().at(-1)).toBe(carol.createdDate);
  });
});

describe("NotificationBell when no answer comes", () => {
  it.each<Read>([FAILED, { kind: "signIn" }])(
    "offers Try again in the list when the load after a press ends in $kind",
    async (answer) => {
      readNotifications.mockResolvedValueOnce(answer);
      await renderPage();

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

  it("keeps the entries when the read after a new start gets no answer, and Try again reads the list again", async () => {
    readNotifications.mockResolvedValueOnce(loaded([alice]));
    await renderPage();
    await pressBell();
    readNotifications.mockResolvedValueOnce(FAILED);

    await start();

    expectPageKept();
    expect(screen.getByText("Alice")).toBeInTheDocument();
    expect(screen.getByText("Something went wrong")).toBeInTheDocument();

    readNotifications.mockResolvedValueOnce(loaded([bob, alice]));
    await press("Try again");

    expect(screen.getByText("Bob")).toBeInTheDocument();
    expect(screen.queryByText("Something went wrong")).not.toBeInTheDocument();
  });

  it("shows no failure when the read after a new start succeeds and only the one before it failed", async () => {
    const first = Promise.withResolvers<Read>();
    const second = Promise.withResolvers<Read>();
    readNotifications.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    await renderPage();
    await pressBell();
    await start();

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
    await pressBell();
    readNotifications.mockResolvedValueOnce(FAILED);
    await start();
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

  it("leaves the focus alone when the read after a new start fails", async () => {
    readNotifications.mockResolvedValue(loaded([alice]));
    await renderPage();
    await pressBell();
    const answer = Promise.withResolvers<Read>();
    readNotifications.mockReturnValueOnce(answer.promise);
    await start();
    act(() => (document.activeElement as HTMLElement).blur());
    expect(document.body).toHaveFocus();

    answer.resolve(FAILED);
    await settle();

    expect(screen.getByRole("button", { name: "Try again" })).not.toHaveFocus();
  });

  it("keeps the focus on Try again when the read after a new start fails after Load More did", async () => {
    readNotifications.mockResolvedValue(loaded([alice], "cursor-1"));
    await renderPage();
    await pressBell();
    readNotifications.mockResolvedValue(FAILED);
    screen.getByRole("button", { name: "Load More" }).focus();
    await press("Load More");

    await start();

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

  it("keeps the entries and the focus on one of them while and after a new start reads the open list again", async () => {
    readNotifications.mockResolvedValue(loaded([alice]));
    await renderPage();
    await pressBell();
    const answer = Promise.withResolvers<Read>();
    readNotifications.mockReturnValueOnce(answer.promise);
    const approve = screen.getByRole("button", { name: "Approve Alice" });
    approve.focus();

    await start();
    expect(readNotifications).toHaveBeenCalledTimes(2);
    expect(approve).toHaveFocus();

    answer.resolve(loaded([bob, alice]));
    await settle();
    expect(screen.getByText("Bob")).toBeInTheDocument();
    expect(approve).toHaveFocus();
  });

  it("announces a read after a new start that gets no answer", async () => {
    readNotifications.mockResolvedValue(loaded([]));
    await renderPage();
    await pressBell();
    readNotifications.mockResolvedValueOnce(FAILED);

    await start();

    expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong");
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
      title: "Something went wrong. Try again.",
      type: "error",
    });
  });

  it("approves as the bell's person", async () => {
    readNotifications.mockResolvedValue(loaded([alice]));
    approveFollowRequest.mockResolvedValue(WORKED);
    await renderPage();
    await pressBell();

    await press("Approve Alice");

    expect(approveFollowRequest).toHaveBeenCalledExactlyOnceWith("a", "request-alice");
    expect(screen.getByText("Approved")).toBeInTheDocument();
  });

  it("shows that a request is gone when approving it is refused", async () => {
    const gone = { ...alice, followRequest: null } as NotificationEntryFragment;
    readNotifications
      .mockResolvedValueOnce(loaded([alice, bob]))
      .mockResolvedValueOnce(loaded([gone, bob]));
    approveFollowRequest.mockResolvedValue({
      kind: "refused",
      error: { __typename: "RefusedError", reference: "reference-1" },
    });
    await renderPage();
    await pressBell();

    await press("Approve Alice");

    expect(screen.getByText("Already answered or withdrawn")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Approve Alice" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Approve Bob" })).toBeEnabled();
  });
});

describe("NotificationBell when answers overlap", () => {
  it("leaves out an older answer that arrives after a newer one", async () => {
    const older = Promise.withResolvers<Read>();
    readNotifications.mockReturnValueOnce(older.promise).mockResolvedValueOnce(loaded([bob]));
    await renderPage();
    await pressBell();
    await start();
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
    await start();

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
    readNotifications.mockResolvedValueOnce(loaded([...firstPage.slice(1), alice, bob], "cursor-3"));

    await start();

    expect(readNotifications).toHaveBeenLastCalledWith({ first: 12 });
    expect(approve).toHaveFocus();
    expect(screen.queryByText("Early 0")).not.toBeInTheDocument();

    await press("Load More");

    expect(readNotifications).toHaveBeenLastCalledWith({ first: 10, after: "cursor-3" });
  });
});

it.each([
  ["is held", () => new Promise<Read>(() => {})],
  ["fails", async () => FAILED],
])("shows another person nothing of the person before when their read %s", async (_how, answer) => {
  readNotifications.mockResolvedValue(loaded([alice]));
  const view = renderWithMessages(<Navbar />);
  count(1);
  expect(bell()).toHaveAccessibleName("Notifications, 1 new");
  await pressBell();
  expect(screen.getByText("Alice")).toBeInTheDocument();
  readNotifications.mockImplementation(answer);

  Object.assign(session, { subject: "b", user: { name: "Bob" }, session: { id: "2" } });
  view.rerender(<Navbar />);
  await settle();

  expect(bell()).toHaveAccessibleName("Notifications");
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

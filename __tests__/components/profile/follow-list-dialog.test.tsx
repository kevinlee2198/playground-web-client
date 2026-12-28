import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import messages from "../../../messages/en.json";
import { stubEndOfListInView, stubIntersectionObserver } from "../../helpers/intersection-observer";
import type { readFollowers } from "@/app/api/read/followers/read-followers";

const {
  mockReadFollowers,
  mockReadFollowing,
  mockRemoveFollower,
  mockFollowUser,
  mockUnfollowUser,
  mockToastAdd,
  mockRefresh,
} = vi.hoisted(() => ({
  mockReadFollowers: vi.fn(),
  mockReadFollowing: vi.fn(),
  mockRemoveFollower: vi.fn(),
  mockFollowUser: vi.fn(),
  mockUnfollowUser: vi.fn(),
  mockToastAdd: vi.fn(),
  mockRefresh: vi.fn(),
}));

vi.mock("@/components/profile/actions", () => ({
  followUser: mockFollowUser,
  unfollowUser: mockUnfollowUser,
  removeFollower: mockRemoveFollower,
}));

vi.mock("@/components/auth/page-person", () => ({ usePageSubject: () => "me" }));

vi.mock("@/app/api/read/followers/read-followers", () => ({
  readFollowers: mockReadFollowers,
}));

vi.mock("@/app/api/read/following/read-following", () => ({
  readFollowing: mockReadFollowing,
}));

vi.mock("@/components/ui/toast", () => ({
  toast: { add: mockToastAdd, close: vi.fn() },
}));

vi.mock("@/i18n/navigation", () => ({
  useRouter: () => ({ refresh: mockRefresh }),
  Link: ({
    href,
    children,
    className,
  }: {
    href: string;
    children: React.ReactNode;
    className?: string;
  }) => (
    <a href={href} className={className}>
      {children}
    </a>
  ),
}));

import { FollowListDialog } from "@/components/profile/follow-list-dialog";

type FollowListAnswer = Awaited<ReturnType<typeof readFollowers>>;

function deferred() {
  return Promise.withResolvers<FollowListAnswer>();
}

function page(
  names: string[],
  nextCursor: string | null = null,
  viewerFollowsUser: boolean | null = false,
): FollowListAnswer {
  return {
    kind: "loaded",
    data: {
      edges: names.map((name, i) => ({
        node: {
          id: `follow-${name}`,
          user: {
            id: String(i + 1),
            username: name.toLowerCase(),
            displayName: name,
            profilePicture: null,
            viewerFollowsUser,
            userFollowsViewer: false,
            viewerSentFollowRequest: null,
            canUpdate: false,
          },
        },
      })),
      pageInfo: { hasNextPage: nextCursor !== null, endCursor: nextCursor },
    },
  };
}

function expectFirstPageRead(read: typeof mockReadFollowers, userId = "7") {
  expect(read).toHaveBeenLastCalledWith({ userId }, expect.any(AbortSignal));
}

interface DialogProps {
  open?: boolean;
  type?: "followers" | "following";
  userId?: string;
  isOwnProfile?: boolean;
}

function dialog({
  open = true,
  type = "followers",
  userId = "7",
  isOwnProfile = false,
}: DialogProps = {}) {
  return (
    <NextIntlClientProvider locale="en" messages={messages}>
      <FollowListDialog
        open={open}
        onOpenChange={vi.fn()}
        userId={userId}
        type={type}
        isOwnProfile={isOwnProfile}
      />
    </NextIntlClientProvider>
  );
}

function liveRegionText() {
  return Array.from(document.querySelectorAll("[aria-live]"))
    .map((region) => region.textContent)
    .join(" | ");
}

async function renderDialog(props?: DialogProps) {
  const view = render(dialog(props));
  await waitFor(() =>
    expect(screen.getByRole("dialog")).toContainElement(
      document.activeElement as HTMLElement | null,
    ),
  );
  return view;
}

async function pressTryAgain() {
  const retry = await screen.findByRole("button", { name: "Try again" });
  retry.focus();
  fireEvent.click(retry);
}

function nextFrame() {
  return act(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())));
}

async function removeFollowerNamed(name: string, outcome: unknown = removed) {
  const answer = Promise.withResolvers<unknown>();
  mockRemoveFollower.mockReturnValueOnce(answer.promise);
  fireEvent.click(screen.getByRole("button", { name: `More options for ${name}` }));
  fireEvent.click(await screen.findByRole("menuitem", { name: "Remove" }));
  await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
  await nextFrame();
  await act(async () => answer.resolve(outcome));
}

function unfollowed(wasMutualFollow: boolean) {
  return { kind: "worked", data: { __typename: "UnfollowUserResponse", wasMutualFollow } };
}

const followed = { kind: "worked", data: { __typename: "FollowUserResponse" } };
const removed = { kind: "worked", data: { __typename: "RemoveFollowerResponse" } };
const refused = {
  kind: "refused",
  error: { __typename: "RefusedError", reference: "reference-1" },
};
const REFUSED = "That's no longer possible. This page now shows the latest.";

async function press(name: string) {
  const button = screen.getByRole("button", { name });
  button.focus();
  await act(async () => {
    fireEvent.click(button);
  });
}

async function undoFromToast() {
  const [{ actionProps }] = mockToastAdd.mock.calls.findLast(([shown]) => shown.actionProps)!;
  await act(async () => actionProps.onClick());
}

describe("FollowListDialog", () => {
  let intersect: () => Promise<void>;
  let intersectIfObserved: () => void;

  beforeEach(() => {
    vi.resetAllMocks();
    ({ intersect, intersectIfObserved } = stubIntersectionObserver());
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    Reflect.deleteProperty(Element.prototype, "getAnimations");
  });

  it("lists the people loaded", async () => {
    mockReadFollowers.mockResolvedValueOnce(page(["Ada", "Grace"]));

    await renderDialog();

    expect(await screen.findByRole("link", { name: "Ada" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Grace" })).toBeInTheDocument();
    expect(mockReadFollowers).toHaveBeenCalledOnce();
    expectFirstPageRead(mockReadFollowers);
  });

  it("says nobody is there when the list is empty", async () => {
    mockReadFollowers.mockResolvedValueOnce(page([]));

    await renderDialog();

    expect(await screen.findByText("No followers yet")).toBeInTheDocument();
  });

  it("says the person is not found, with no retry, when their list is hidden or they are gone", async () => {
    mockReadFollowers.mockResolvedValueOnce({ kind: "notFound" });

    await renderDialog();

    expect(await screen.findByText("User not found")).toBeInTheDocument();
    expect(liveRegionText()).not.toContain("Loading…");
    expect(screen.queryByText("No followers yet")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
  });

  it("takes the rows away when the next page is not found, and moves focus from them to the title", async () => {
    mockReadFollowers
      .mockResolvedValueOnce(page(["Ada"], "c1"))
      .mockResolvedValueOnce({ kind: "notFound" });

    await renderDialog();
    (await screen.findByRole("link", { name: "Ada" })).focus();
    await intersect();

    expect(await screen.findByText("User not found")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Ada" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Followers" })).toHaveFocus();
  });

  it("moves focus to the title when a retried next page is not found", async () => {
    mockReadFollowers
      .mockResolvedValueOnce(page(["Ada"], "c1"))
      .mockResolvedValueOnce({ kind: "failed" })
      .mockResolvedValueOnce({ kind: "notFound" });

    await renderDialog();
    await screen.findByRole("link", { name: "Ada" });
    await intersect();
    await pressTryAgain();

    expect(await screen.findByText("User not found")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Followers" })).toHaveFocus();
  });

  it("leaves focus alone when it is outside the list as the next page is not found", async () => {
    mockReadFollowers
      .mockResolvedValueOnce(page(["Ada"], "c1"))
      .mockResolvedValueOnce({ kind: "notFound" });

    await renderDialog();
    await screen.findByRole("link", { name: "Ada" });
    const close = screen.getByRole("button", { name: "Close" });
    close.focus();
    await intersect();

    expect(await screen.findByText("User not found")).toBeInTheDocument();
    expect(close).toHaveFocus();
  });

  it("asks for the next page once while it is loading, and adds it under the first", async () => {
    const nextPage = deferred();
    mockReadFollowers
      .mockResolvedValueOnce(page(["Ada"], "c1"))
      .mockReturnValueOnce(nextPage.promise);

    await renderDialog();
    await screen.findByRole("link", { name: "Ada" });
    await intersect();
    intersectIfObserved();

    expect(mockReadFollowers).toHaveBeenCalledTimes(2);
    expect(mockReadFollowers).toHaveBeenLastCalledWith({ userId: "7", after: "c1" });
    expect(screen.getAllByRole("status").map((status) => status.textContent)).toContain("Loading…");

    await act(async () => nextPage.resolve(page(["Grace"])));

    expect(screen.getAllByRole("listitem").map((row) => row.textContent)).toEqual([
      expect.stringContaining("Ada"),
      expect.stringContaining("Grace"),
    ]);
  });

  it("offers a retry when loading fails, keeps it busy while it runs, and moves focus to the title", async () => {
    const retry = deferred();
    mockReadFollowers
      .mockResolvedValueOnce({ kind: "failed" })
      .mockReturnValueOnce(retry.promise);

    await renderDialog();

    expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong");
    expect(liveRegionText()).toBe("");

    await pressTryAgain();

    expect(screen.getByRole("button", { name: "Try again" })).toHaveAttribute("aria-busy", "true");
    expect(mockReadFollowers).toHaveBeenCalledTimes(2);
    expectFirstPageRead(mockReadFollowers);

    await act(async () => retry.resolve(page(["Ada"])));

    expect(screen.getByRole("link", { name: "Ada" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Followers" })).toHaveFocus();
  });

  it("asks the person to sign in when that is why the list did not load", async () => {
    mockReadFollowers.mockResolvedValueOnce({ kind: "signIn" });

    await renderDialog();

    expect(await screen.findByText("Sign in, then try again.")).toBeInTheDocument();
  });

  it("keeps the people loaded when the next page fails, and retries only that page with focus on the last row", async () => {
    const retry = deferred();
    mockReadFollowers
      .mockResolvedValueOnce(page(["Ada"], "c1"))
      .mockResolvedValueOnce({ kind: "failed" })
      .mockReturnValueOnce(retry.promise);

    await renderDialog();
    await screen.findByRole("link", { name: "Ada" });
    await intersect();

    expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong");
    expect(screen.getByRole("link", { name: "Ada" })).toBeInTheDocument();
    intersectIfObserved();
    expect(mockReadFollowers).toHaveBeenCalledTimes(2);

    await pressTryAgain();

    expect(mockReadFollowers).toHaveBeenCalledTimes(3);
    expect(mockReadFollowers).toHaveBeenLastCalledWith({ userId: "7", after: "c1" });

    await act(async () => retry.resolve(page(["Grace"])));

    const [ada, grace] = screen.getAllByRole("listitem");
    expect(ada).toHaveFocus();
    expect(grace).toHaveTextContent("Grace");
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
  });

  it("goes on loading by itself while the end stays in view, also after a failed page is retried", async () => {
    stubEndOfListInView();
    mockReadFollowers
      .mockResolvedValueOnce(page(["Ada"], "c1"))
      .mockResolvedValueOnce({ kind: "failed" })
      .mockResolvedValueOnce(page(["Grace"], "c2"))
      .mockResolvedValueOnce(page(["Linus"], "c3"))
      .mockResolvedValueOnce(page(["Alan"]));

    await renderDialog();
    await pressTryAgain();

    expect(await screen.findByRole("link", { name: "Alan" })).toBeInTheDocument();
    expect(mockReadFollowers.mock.calls.map(([{ after }]) => after)).toEqual([
      undefined,
      "c1",
      "c1",
      "c2",
      "c3",
    ]);
  });

  it("loads the next page instead of saying nobody is there when every loaded follower is removed", async () => {
    mockReadFollowers
      .mockResolvedValueOnce(page(["Ada"], "c1"))
      .mockResolvedValueOnce(page(["Grace"]));

    await renderDialog({ isOwnProfile: true });
    await screen.findByRole("link", { name: "Ada" });
    await removeFollowerNamed("Ada");

    expect(screen.queryByRole("link", { name: "Ada" })).not.toBeInTheDocument();
    expect(screen.queryByText("No followers yet")).not.toBeInTheDocument();

    await intersect();

    expect(await screen.findByRole("link", { name: "Grace" })).toBeInTheDocument();
  });

  it("does not bring back a follower removed while the next page was loading", async () => {
    const nextPage = deferred();
    mockReadFollowers
      .mockResolvedValueOnce(page(["Ada", "Linus"], "c1"))
      .mockReturnValueOnce(nextPage.promise);

    await renderDialog({ isOwnProfile: true });
    await screen.findByRole("link", { name: "Ada" });
    await intersect();
    await removeFollowerNamed("Ada");
    await act(async () => nextPage.resolve(page(["Grace"])));

    expect(screen.getByRole("link", { name: "Grace" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Linus" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Ada" })).not.toBeInTheDocument();
    expect(mockReadFollowers).toHaveBeenCalledTimes(2);
  });

  it("keeps a row's new follow when the next page lands", async () => {
    const nextPage = deferred();
    const firstPage = page(["Ada"], "c1");
    if (firstPage.kind === "loaded") firstPage.data.edges[0].node.user.userFollowsViewer = true;
    mockReadFollowers.mockResolvedValueOnce(firstPage).mockReturnValueOnce(nextPage.promise);
    mockFollowUser.mockResolvedValueOnce(followed);

    await renderDialog();
    expect(await screen.findByText("Follows you")).toBeInTheDocument();
    await intersect();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Follow Ada" }));
    });
    await act(async () => nextPage.resolve(page(["Grace"])));

    expect(screen.getByRole("link", { name: "Grace" })).toBeInTheDocument();
    expect(screen.queryByText("Follows you")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Unfollow Ada" })).toBeInTheDocument();
  });

  it("reads the list again when following is refused, and keeps the rows and the focus meanwhile", async () => {
    const newList = deferred();
    mockReadFollowers
      .mockResolvedValueOnce(page(["Ada", "Grace"]))
      .mockReturnValueOnce(newList.promise);
    mockFollowUser.mockResolvedValueOnce(refused);
    await renderDialog();
    await screen.findByRole("link", { name: "Ada" });

    await press("Follow Ada");

    expect(mockToastAdd).toHaveBeenCalledExactlyOnceWith({ title: REFUSED, type: "error" });
    expectFirstPageRead(mockReadFollowers);
    expect(screen.getByRole("button", { name: "Follow Ada" })).toHaveFocus();

    await act(async () => newList.resolve(page(["Grace"])));

    expect(screen.queryByRole("link", { name: "Ada" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Follow Grace" })).toHaveFocus();
  });

  it("keeps the list that was read again when a page asked for before answers not found", async () => {
    const oldNextPage = deferred();
    mockReadFollowers
      .mockResolvedValueOnce(page(["Ada"], "c1"))
      .mockReturnValueOnce(oldNextPage.promise)
      .mockResolvedValueOnce(page(["Ada", "Grace"]));
    mockFollowUser.mockResolvedValueOnce(refused);
    await renderDialog();
    await screen.findByRole("link", { name: "Ada" });
    await intersect();
    await press("Follow Ada");
    expect(await screen.findByRole("link", { name: "Grace" })).toBeInTheDocument();

    await act(async () => oldNextPage.resolve({ kind: "notFound" }));

    expect(screen.queryByText("User not found")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Grace" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Follow Ada" })).toHaveFocus();
  });

  it("keeps the rows when the list could not be read again, and offers to try again", async () => {
    mockReadFollowers
      .mockResolvedValueOnce(page(["Ada"]))
      .mockResolvedValueOnce({ kind: "failed" })
      .mockResolvedValueOnce(page(["Grace"]));
    mockFollowUser.mockResolvedValueOnce(refused);
    await renderDialog();
    await screen.findByRole("link", { name: "Ada" });

    await press("Follow Ada");
    expect(screen.getByRole("link", { name: "Ada" })).toBeInTheDocument();
    await pressTryAgain();

    expect(await screen.findByRole("link", { name: "Grace" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
  });

  it("offers no Follow to a visitor", async () => {
    mockReadFollowers.mockResolvedValueOnce(page(["Ada", "Grace"], null, null));

    await renderDialog();

    expect(await screen.findByRole("link", { name: "Ada" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /follow/i })).not.toBeInTheDocument();
  });

  it("offers no Follow on the person's own row in somebody else's list", async () => {
    const people = page(["Ada", "Myself"]);
    if (people.kind === "loaded") people.data.edges[1].node.user.canUpdate = true;
    mockReadFollowers.mockResolvedValueOnce(people);

    await renderDialog();

    expect(await screen.findByRole("link", { name: "Myself" })).toBeInTheDocument();
    expect(
      screen.getAllByRole("button", { name: /follow/i }).map((button) => button.ariaLabel),
    ).toEqual(["Follow Ada"]);
  });

  it.each([
    { whose: "one's own", isOwnProfile: true, refreshes: 1 },
    { whose: "somebody else's", isOwnProfile: false, refreshes: 0 },
  ])("following in $whose list reads the page behind it $refreshes times", async (list) => {
    mockReadFollowers.mockResolvedValueOnce(page(["Ada"]));
    mockFollowUser.mockResolvedValueOnce(followed);
    await renderDialog({ isOwnProfile: list.isOwnProfile });
    await screen.findByRole("link", { name: "Ada" });

    await press("Follow Ada");

    expect(screen.getByRole("button", { name: "Unfollow Ada" })).toBeInTheDocument();
    expect(mockRefresh).toHaveBeenCalledTimes(list.refreshes);
    expect(mockReadFollowers).toHaveBeenCalledOnce();
  });

  it("removes a follower without a message, and keeps one who could not be removed", async () => {
    mockReadFollowers.mockResolvedValueOnce(page(["Ada", "Grace"]));
    await renderDialog({ isOwnProfile: true });
    await screen.findByRole("link", { name: "Ada" });

    await removeFollowerNamed("Ada");

    expect(mockRemoveFollower).toHaveBeenCalledExactlyOnceWith("me", "1");
    expect(screen.queryByRole("link", { name: "Ada" })).not.toBeInTheDocument();
    expect(mockToastAdd).not.toHaveBeenCalled();

    await removeFollowerNamed("Grace", { kind: "failed" });

    expect(mockToastAdd).toHaveBeenCalledExactlyOnceWith({
      title: "Something went wrong. Try again.",
      type: "error",
    });
    expect(screen.getByRole("link", { name: "Grace" })).toBeInTheDocument();
  });

  it("reads the list again when removing a follower is refused", async () => {
    mockReadFollowers
      .mockResolvedValueOnce(page(["Ada", "Grace"]))
      .mockResolvedValueOnce(page(["Grace"]));
    await renderDialog({ isOwnProfile: true });
    await screen.findByRole("link", { name: "Ada" });

    await removeFollowerNamed("Ada", refused);

    expect(screen.queryByRole("link", { name: "Ada" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Grace" })).toBeInTheDocument();
  });

  it("moves focus to the next row, else the previous, else the title, after removing a follower", async () => {
    mockReadFollowers.mockResolvedValueOnce(page(["Ada", "Grace", "Linus"]));

    await renderDialog({ isOwnProfile: true });
    await screen.findByRole("link", { name: "Ada" });

    await removeFollowerNamed("Grace");
    expect(screen.getByRole("button", { name: "More options for Linus" })).toHaveFocus();

    await removeFollowerNamed("Linus");
    expect(screen.getByRole("button", { name: "More options for Ada" })).toHaveFocus();

    await removeFollowerNamed("Ada");
    expect(screen.getByRole("heading", { name: "Followers" })).toHaveFocus();
  });

  it("announces the state, not the rows", async () => {
    const firstPage = deferred();
    mockReadFollowers.mockReturnValueOnce(firstPage.promise);

    await renderDialog();

    expect(liveRegionText()).toContain("Loading…");

    await act(async () => firstPage.resolve(page(["Ada"], "c1")));

    expect(screen.getByRole("link", { name: "Ada" })).toBeInTheDocument();
    expect(liveRegionText()).not.toContain("Ada");
  });

  it("announces an empty list where it said it was loading", async () => {
    const firstPage = deferred();
    mockReadFollowers.mockReturnValueOnce(firstPage.promise);
    await renderDialog();
    const liveRegion = screen.getByText("Loading…").closest("[aria-live]");

    await act(async () => firstPage.resolve(page([])));

    expect(liveRegion).toBeInTheDocument();
    expect(liveRegion).toHaveTextContent("No followers yet");
  });

  it("puts only rows inside the list", async () => {
    mockReadFollowers.mockResolvedValueOnce(page(["Ada"], "c1"));

    await renderDialog();
    await screen.findByRole("link", { name: "Ada" });

    expect(document.querySelector("ul > :not(li)")).toBeNull();
  });

  it("shows the list that is open when an answer for the other list lands late", async () => {
    const followers = deferred();
    const following = deferred();
    mockReadFollowers.mockReturnValueOnce(followers.promise);
    mockReadFollowing.mockReturnValueOnce(following.promise);

    const { rerender } = await renderDialog({ type: "followers" });
    rerender(dialog({ type: "following" }));
    await waitFor(() => expectFirstPageRead(mockReadFollowing));

    await act(async () => following.resolve(page(["Followee"])));
    await act(async () => followers.resolve(page(["Follower"])));

    expect(screen.getByRole("link", { name: "Followee" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Follower" })).not.toBeInTheDocument();
  });

  it("keeps loading the open list when the other list answers first", async () => {
    const followers = deferred();
    const following = deferred();
    mockReadFollowers.mockReturnValueOnce(followers.promise);
    mockReadFollowing.mockReturnValueOnce(following.promise);

    const { rerender } = await renderDialog({ type: "followers" });
    rerender(dialog({ type: "following" }));
    await waitFor(() => expectFirstPageRead(mockReadFollowing));

    await act(async () => followers.resolve(page(["Follower"])));

    expect(screen.queryByRole("link", { name: "Follower" })).not.toBeInTheDocument();

    await act(async () => following.resolve(page(["Followee"])));

    expect(screen.getByRole("link", { name: "Followee" })).toBeInTheDocument();
  });

  it("does not show the list loaded before while the open list loads", async () => {
    const following = deferred();
    mockReadFollowers.mockResolvedValueOnce(page(["Follower"]));
    mockReadFollowing.mockReturnValueOnce(following.promise);

    const { rerender } = await renderDialog({ type: "followers" });
    await screen.findByRole("link", { name: "Follower" });
    rerender(dialog({ type: "following" }));

    expect(screen.queryByRole("link", { name: "Follower" })).not.toBeInTheDocument();

    await act(async () => following.resolve(page(["Followee"])));

    expect(screen.getByRole("link", { name: "Followee" })).toBeInTheDocument();
  });

  it("shows the open profile's list when another profile's answer lands late", async () => {
    const first = deferred();
    const second = deferred();
    mockReadFollowers
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);

    const { rerender } = await renderDialog({ userId: "1" });
    rerender(dialog({ userId: "2" }));
    await waitFor(() => expectFirstPageRead(mockReadFollowers, "2"));

    await act(async () => second.resolve({ kind: "notFound" }));
    await act(async () => first.resolve(page(["Ada"])));

    expect(screen.getByText("User not found")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Ada" })).not.toBeInTheDocument();
  });

  it("drops an answer from before the dialog was closed and opened again", async () => {
    const beforeClosing = deferred();
    const afterReopening = deferred();
    mockReadFollowers
      .mockReturnValueOnce(beforeClosing.promise)
      .mockReturnValueOnce(afterReopening.promise);

    const { rerender } = await renderDialog();
    rerender(dialog({ open: false }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    rerender(dialog());
    await waitFor(() => expect(mockReadFollowers).toHaveBeenCalledTimes(2));

    await act(async () => afterReopening.resolve(page(["Grace"])));
    await act(async () => beforeClosing.resolve(page(["Ada"])));

    expect(screen.getByRole("link", { name: "Grace" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Ada" })).not.toBeInTheDocument();
  });

  it("ignores the answer of a read that was given up", async () => {
    const givenUp = deferred();
    const newest = deferred();
    mockReadFollowers
      .mockReturnValueOnce(givenUp.promise)
      .mockReturnValueOnce(newest.promise);

    render(<StrictMode>{dialog()}</StrictMode>);
    await waitFor(() => expect(mockReadFollowers).toHaveBeenCalledTimes(2));
    await act(async () => newest.resolve(page(["Ada"])));
    await act(async () => givenUp.resolve(page(["Ada"])));

    expect(screen.getAllByRole("listitem")).toHaveLength(1);
  });

  it("goes on with the same list when it reopens during the closing animation", async () => {
    const firstPage = deferred();
    mockReadFollowers.mockReturnValueOnce(firstPage.promise);
    const { rerender } = await renderDialog();
    const { promise: closing } = Promise.withResolvers<void>();
    Element.prototype.getAnimations = () => [{ finished: closing }] as unknown as Animation[];

    rerender(dialog({ open: false }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    rerender(dialog());
    await act(async () => firstPage.resolve(page(["Ada"])));

    expect(screen.getByRole("link", { name: "Ada" })).toBeInTheDocument();
    expect(mockReadFollowers).toHaveBeenCalledOnce();
  });

  describe("unfollowing on your own Following list", () => {
    async function openOwnFollowing() {
      mockReadFollowing.mockResolvedValueOnce(page(["Ada", "Grace"], null, true));
      await renderDialog({ isOwnProfile: true, type: "following" });
      await screen.findByRole("link", { name: "Ada" });
    }

    it("keeps the row, turns its button to Follow, and keeps focus and the announcement on it", async () => {
      mockUnfollowUser.mockResolvedValue(unfollowed(false));
      await openOwnFollowing();

      await press("Unfollow Ada");

      expect(screen.getByRole("link", { name: "Ada" })).toBeInTheDocument();
      const follow = screen.getByRole("button", { name: "Follow Ada" });
      expect(follow).toHaveAttribute("aria-pressed", "false");
      expect(follow).toHaveFocus();
      expect(liveRegionText().match(/Unfollowed Ada/g)).toHaveLength(1);
      expect(mockToastAdd).not.toHaveBeenCalled();
    });

    it("follows again from the same row", async () => {
      mockUnfollowUser.mockResolvedValue(unfollowed(false));
      mockFollowUser.mockResolvedValue(followed);
      await openOwnFollowing();

      await press("Unfollow Ada");
      await press("Follow Ada");

      const unfollow = screen.getByRole("button", { name: "Unfollow Ada" });
      expect(unfollow).toHaveAttribute("aria-pressed", "true");
      expect(unfollow).toHaveFocus();
      expect(screen.getAllByRole("listitem")).toHaveLength(2);
    });

    it("shows Requested when following a now-private account again from the row", async () => {
      mockUnfollowUser.mockResolvedValue(unfollowed(false));
      mockFollowUser.mockResolvedValue({
        kind: "worked",
        data: { __typename: "FollowRequestSentResponse", followRequest: { id: "r1" } },
      });
      await openOwnFollowing();

      await press("Unfollow Ada");
      await press("Follow Ada");

      expect(
        screen.getByRole("button", { name: "Cancel follow request for Ada" }),
      ).toHaveTextContent("Requested");
    });

    it("agrees with the undo toast when the toast undoes a mutual unfollow, and the row can unfollow again", async () => {
      mockUnfollowUser.mockResolvedValue(unfollowed(true));
      mockFollowUser.mockResolvedValue(followed);
      await openOwnFollowing();

      await press("Unfollow Ada");
      expect(mockToastAdd.mock.calls[0][0].title).toBe(
        "Unfollowed Ada. You can no longer message each other.",
      );
      await undoFromToast();

      expect(screen.getByRole("button", { name: "Unfollow Ada" })).toHaveAttribute(
        "aria-pressed",
        "true",
      );

      await press("Unfollow Ada");

      expect(mockUnfollowUser).toHaveBeenCalledTimes(2);
      expect(screen.getByRole("button", { name: "Follow Ada" })).toBeInTheDocument();
    });

    it("brings back somebody the list no longer holds when their unfollow is undone", async () => {
      mockUnfollowUser.mockResolvedValueOnce(unfollowed(true)).mockResolvedValueOnce(refused);
      mockFollowUser.mockResolvedValue(followed);
      await openOwnFollowing();
      await press("Unfollow Ada");
      mockReadFollowing.mockResolvedValueOnce(page(["Grace"], null, true));
      await press("Unfollow Grace");
      expect(screen.queryByRole("link", { name: "Ada" })).not.toBeInTheDocument();
      mockReadFollowing.mockResolvedValueOnce(page(["Ada", "Grace"], null, true));

      await undoFromToast();

      expect(mockFollowUser).toHaveBeenCalledExactlyOnceWith("me", "1");
      expect(screen.getByRole("button", { name: "Unfollow Ada" })).toBeInTheDocument();
    });

    it("shows an undone unfollow in the list that was opened again meanwhile", async () => {
      mockUnfollowUser.mockResolvedValueOnce(unfollowed(true));
      mockFollowUser.mockResolvedValue(followed);
      mockReadFollowing
        .mockResolvedValueOnce(page(["Ada", "Grace"], null, true))
        .mockResolvedValueOnce(page(["Grace"], null, true))
        .mockResolvedValueOnce(page(["Ada", "Grace"], null, true));
      const own = { isOwnProfile: true, type: "following" } as const;
      const { rerender } = await renderDialog(own);
      await screen.findByRole("link", { name: "Ada" });
      await press("Unfollow Ada");
      rerender(dialog({ ...own, open: false }));
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      rerender(dialog(own));
      await screen.findByRole("link", { name: "Grace" });
      expect(screen.queryByRole("link", { name: "Ada" })).not.toBeInTheDocument();
      mockRefresh.mockClear();

      await undoFromToast();

      expect(mockFollowUser).toHaveBeenCalledExactlyOnceWith("me", "1");
      expect(screen.getByRole("button", { name: "Unfollow Ada" })).toBeInTheDocument();
      expect(mockRefresh).toHaveBeenCalledOnce();
    });

    it("shows an undone unfollow in a row that was read again meanwhile", async () => {
      mockUnfollowUser.mockResolvedValueOnce(unfollowed(true)).mockResolvedValueOnce(refused);
      mockFollowUser.mockResolvedValue(followed);
      mockReadFollowers
        .mockResolvedValueOnce(page(["Ada", "Grace"], null, true))
        .mockResolvedValueOnce(page(["Ada", "Grace"]));
      await renderDialog({ isOwnProfile: true });
      await screen.findByRole("link", { name: "Ada" });
      await press("Unfollow Ada");
      await press("Unfollow Grace");

      await undoFromToast();

      expect(screen.getByRole("button", { name: "Unfollow Ada" })).toBeInTheDocument();
      expect(mockReadFollowers).toHaveBeenCalledTimes(2);
    });

    it("stays followed when the row follows again before the toast's Undo is pressed", async () => {
      mockUnfollowUser.mockResolvedValue(unfollowed(true));
      mockFollowUser.mockResolvedValue(followed);
      await openOwnFollowing();

      await press("Unfollow Ada");
      await press("Follow Ada");
      await undoFromToast();

      expect(mockFollowUser).toHaveBeenCalledTimes(2);
      expect(screen.getByRole("button", { name: "Unfollow Ada" })).toHaveAttribute(
        "aria-pressed",
        "true",
      );
    });
  });
});

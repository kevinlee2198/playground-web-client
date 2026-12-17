import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import messages from "../../../messages/en.json";
import type { FollowListResult } from "@/lib/types/follow";

const {
  mockLoadFollowers,
  mockLoadFollowing,
  mockRemoveFollower,
  mockFollowUser,
  mockUnfollowUser,
  mockToastAdd,
} = vi.hoisted(() => ({
  mockLoadFollowers: vi.fn(),
  mockLoadFollowing: vi.fn(),
  mockRemoveFollower: vi.fn(),
  mockFollowUser: vi.fn(),
  mockUnfollowUser: vi.fn(),
  mockToastAdd: vi.fn(),
}));

vi.mock("@/app/[locale]/user/[username]/actions", () => ({
  loadFollowers: mockLoadFollowers,
  loadFollowing: mockLoadFollowing,
  removeFollower: mockRemoveFollower,
  followUser: mockFollowUser,
  unfollowUser: mockUnfollowUser,
}));

vi.mock("@/components/profile/follow-request-actions", () => ({
  cancelFollowRequest: vi.fn(),
}));

vi.mock("@/components/ui/toast", () => ({
  toast: { add: mockToastAdd, close: vi.fn() },
}));

vi.mock("@/i18n/navigation", () => ({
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

function deferred() {
  let resolve!: (value: FollowListResult) => void;
  const promise = new Promise<FollowListResult>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

function page(
  names: string[],
  nextCursor: string | null = null,
  viewerFollowsUser = false,
): FollowListResult {
  return {
    status: "loaded",
    items: names.map((name, i) => ({
      id: `follow-${name}`,
      user: {
        id: i + 1,
        username: name.toLowerCase(),
        displayName: name,
        profilePicture: null,
        viewerFollowsUser,
        userFollowsViewer: false,
        viewerSentFollowRequest: null,
      },
    })),
    nextCursor,
  };
}

interface DialogProps {
  open?: boolean;
  type?: "followers" | "following";
  userId?: number;
  isOwnProfile?: boolean;
}

function dialog({
  open = true,
  type = "followers",
  userId = 7,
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

function stubIntersectionObserver() {
  let observing: IntersectionObserverCallback | null = null;
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      callback: IntersectionObserverCallback;
      constructor(callback: IntersectionObserverCallback) {
        this.callback = callback;
      }
      observe() {
        observing = this.callback;
      }
      disconnect() {
        if (observing === this.callback) observing = null;
      }
    },
  );
  return async function intersect() {
    await waitFor(() => expect(observing).not.toBeNull());
    await act(async () => {
      observing?.(
        [{ isIntersecting: true } as IntersectionObserverEntry],
        {} as IntersectionObserver,
      );
    });
  };
}

function liveRegionText() {
  return Array.from(document.querySelectorAll("[aria-live]"))
    .map((region) => region.textContent)
    .join(" | ");
}

async function removeFollowerNamed(name: string) {
  fireEvent.click(screen.getByRole("button", { name: `More options for ${name}` }));
  await act(async () => {
    fireEvent.click(await screen.findByRole("menuitem", { name: "Remove" }));
  });
}

function unfollowed(wasMutualFollow: boolean) {
  return {
    success: true,
    user: {
      id: 1,
      viewerFollowsUser: false,
      userFollowsViewer: wasMutualFollow,
      viewerSentFollowRequest: null,
      followerCount: 0,
      followingCount: 0,
    },
    wasMutualFollow,
  };
}

function timesAnnounced(message: string) {
  return liveRegionText().split(message).length - 1;
}

async function unfollow(name: string) {
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: `Unfollow ${name}` }));
  });
}

async function undoFromToast() {
  const undo = mockToastAdd.mock.calls.at(-1)?.[0].actionProps.onClick as () => void;
  await act(async () => undo());
}

describe("FollowListDialog", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("lists the people loaded", async () => {
    mockLoadFollowers.mockResolvedValueOnce(page(["Ada", "Grace"]));

    render(dialog());

    expect(await screen.findByRole("link", { name: "Ada" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Grace" })).toBeInTheDocument();
    expect(mockLoadFollowers).toHaveBeenCalledWith(7, undefined);
  });

  it("says the account is private, and that following it shows the list, with no retry", async () => {
    mockLoadFollowers.mockResolvedValueOnce({ status: "private" });

    render(dialog());

    expect(await screen.findByText("This account is private")).toBeInTheDocument();
    expect(
      screen.getByText("This account's full profile is only visible to followers"),
    ).toBeInTheDocument();
    expect(screen.queryByText("Something went wrong")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
  });

  it("offers a retry when loading fails, and the retry loads the list", async () => {
    mockLoadFollowing
      .mockResolvedValueOnce({ status: "error" })
      .mockResolvedValueOnce(page(["Ada"]));

    render(dialog({ type: "following" }));

    expect(await screen.findByText("Something went wrong")).toBeInTheDocument();
    expect(screen.queryByText("This account is private")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(await screen.findByRole("link", { name: "Ada" })).toBeInTheDocument();
    expect(mockLoadFollowing).toHaveBeenCalledTimes(2);
  });

  it("treats a request that never reaches the server as a failure", async () => {
    mockLoadFollowers.mockRejectedValueOnce(new TypeError("Failed to fetch"));

    render(dialog());

    expect(await screen.findByRole("button", { name: "Try again" })).toBeInTheDocument();
  });

  it("says nobody is there when the list is empty", async () => {
    mockLoadFollowers.mockResolvedValueOnce(page([]));

    render(dialog());

    expect(await screen.findByText("No followers yet")).toBeInTheDocument();
  });

  it("says the account is private when the next page comes back hidden, and moves focus to the title", async () => {
    const intersect = stubIntersectionObserver();
    mockLoadFollowers
      .mockResolvedValueOnce(page(["Ada"], "c1"))
      .mockResolvedValueOnce({ status: "private" });

    render(dialog());
    (await screen.findByRole("link", { name: "Ada" })).focus();

    await intersect();

    expect(mockLoadFollowers).toHaveBeenLastCalledWith(7, "c1");
    expect(await screen.findByText("This account is private")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Ada" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Followers" })).toHaveFocus();
  });

  it("says the person is not found, with no retry, when they are gone", async () => {
    mockLoadFollowers.mockResolvedValueOnce({ status: "unavailable" });

    render(dialog());

    expect(await screen.findByText("User not found")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
  });

  it("says the person is not found when they are gone by the next page", async () => {
    const intersect = stubIntersectionObserver();
    mockLoadFollowers
      .mockResolvedValueOnce(page(["Ada"], "c1"))
      .mockResolvedValueOnce({ status: "unavailable" });

    render(dialog());
    await screen.findByRole("link", { name: "Ada" });
    await intersect();

    expect(await screen.findByText("User not found")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Ada" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
  });

  it("adds the next page under the first", async () => {
    const intersect = stubIntersectionObserver();
    mockLoadFollowers
      .mockResolvedValueOnce(page(["Ada"], "c1"))
      .mockResolvedValueOnce(page(["Grace"]));

    render(dialog());
    await screen.findByRole("link", { name: "Ada" });
    await intersect();

    expect(await screen.findByRole("link", { name: "Grace" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ada" })).toBeInTheDocument();
  });

  it("asks for the next page once while it is loading", async () => {
    const intersect = stubIntersectionObserver();
    const nextPage = deferred();
    mockLoadFollowers
      .mockResolvedValueOnce(page(["Ada"], "c1"))
      .mockReturnValueOnce(nextPage.promise);

    render(dialog());
    await screen.findByRole("link", { name: "Ada" });
    await intersect();
    await intersect();

    expect(mockLoadFollowers).toHaveBeenCalledTimes(2);

    await act(async () => nextPage.resolve(page(["Grace"])));
  });

  it("shows the loading state on a retry, so it cannot load twice, and moves focus to the title", async () => {
    const retry = deferred();
    mockLoadFollowers
      .mockResolvedValueOnce({ status: "error" })
      .mockReturnValueOnce(retry.promise);

    render(dialog());
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));

    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
    expect(liveRegionText()).toContain("Loading…");
    expect(screen.getByRole("heading", { name: "Followers" })).toHaveFocus();
    expect(mockLoadFollowers).toHaveBeenCalledTimes(2);

    await act(async () => retry.resolve(page(["Ada"])));

    expect(screen.getByRole("link", { name: "Ada" })).toBeInTheDocument();
  });

  it("keeps the people loaded when the next page fails, and retries only that page", async () => {
    const intersect = stubIntersectionObserver();
    mockLoadFollowers
      .mockResolvedValueOnce(page(["Ada"], "c1"))
      .mockResolvedValueOnce({ status: "error" })
      .mockResolvedValueOnce(page(["Grace"]));

    render(dialog());
    await screen.findByRole("link", { name: "Ada" });
    await intersect();

    expect(await screen.findByText("Couldn't load more")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ada" })).toBeInTheDocument();
    expect(screen.queryByText("Something went wrong")).not.toBeInTheDocument();
    expect(liveRegionText()).toContain("Couldn't load more");

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    });

    expect(mockLoadFollowers).toHaveBeenCalledTimes(3);
    expect(mockLoadFollowers).toHaveBeenLastCalledWith(7, "c1");
    expect(screen.getByRole("link", { name: "Ada" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Grace" })).toBeInTheDocument();
    expect(screen.queryByText("Couldn't load more")).not.toBeInTheDocument();
  });

  it("moves focus to the last control in the list when retrying a next page", async () => {
    const intersect = stubIntersectionObserver();
    const retry = deferred();
    mockLoadFollowers
      .mockResolvedValueOnce(page(["Ada"], "c1"))
      .mockResolvedValueOnce({ status: "error" })
      .mockReturnValueOnce(retry.promise);

    render(dialog());
    await screen.findByRole("link", { name: "Ada" });
    await intersect();
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));

    expect(screen.getByRole("button", { name: "Follow Ada" })).toHaveFocus();

    await act(async () => retry.resolve(page(["Grace"])));
  });

  it("loads the next page instead of saying nobody is there when every loaded follower is removed", async () => {
    const intersect = stubIntersectionObserver();
    mockRemoveFollower.mockResolvedValue({ success: true });
    mockLoadFollowers
      .mockResolvedValueOnce(page(["Ada"], "c1"))
      .mockResolvedValueOnce(page(["Grace"]));

    render(dialog({ isOwnProfile: true }));
    await screen.findByRole("link", { name: "Ada" });
    await removeFollowerNamed("Ada");

    expect(screen.queryByRole("link", { name: "Ada" })).not.toBeInTheDocument();
    expect(screen.queryByText("No followers yet")).not.toBeInTheDocument();

    await intersect();

    expect(await screen.findByRole("link", { name: "Grace" })).toBeInTheDocument();
  });

  it("moves focus to the next row, else the previous, else the title, after removing a follower", async () => {
    mockRemoveFollower.mockResolvedValue({ success: true });
    mockLoadFollowers.mockResolvedValueOnce(page(["Ada", "Grace", "Linus"]));

    render(dialog({ isOwnProfile: true }));
    await screen.findByRole("link", { name: "Ada" });

    await removeFollowerNamed("Grace");
    expect(screen.getByRole("button", { name: "More options for Linus" })).toHaveFocus();

    await removeFollowerNamed("Linus");
    expect(screen.getByRole("button", { name: "More options for Ada" })).toHaveFocus();

    await removeFollowerNamed("Ada");
    expect(screen.getByRole("heading", { name: "Followers" })).toHaveFocus();
  });

  it("announces the state, not the rows", async () => {
    stubIntersectionObserver();
    const firstPage = deferred();
    mockLoadFollowers.mockReturnValueOnce(firstPage.promise);

    render(dialog());

    expect(liveRegionText()).toContain("Loading…");

    await act(async () => firstPage.resolve(page(["Ada"], "c1")));

    expect(screen.getByRole("link", { name: "Ada" })).toBeInTheDocument();
    expect(liveRegionText()).not.toContain("Ada");
  });

  it("puts only rows inside the list", async () => {
    stubIntersectionObserver();
    mockLoadFollowers.mockResolvedValueOnce(page(["Ada"], "c1"));

    render(dialog());
    await screen.findByRole("link", { name: "Ada" });

    expect(document.querySelector("ul > :not(li)")).toBeNull();
  });

  it("shows the list that is open when an answer for the other list lands late", async () => {
    const followers = deferred();
    const following = deferred();
    mockLoadFollowers.mockReturnValueOnce(followers.promise);
    mockLoadFollowing.mockReturnValueOnce(following.promise);

    const { rerender } = render(dialog({ type: "followers" }));
    rerender(dialog({ type: "following" }));

    await act(async () => following.resolve(page(["Followee"])));
    await act(async () => followers.resolve(page(["Follower"])));

    expect(screen.getByRole("link", { name: "Followee" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Follower" })).not.toBeInTheDocument();
  });

  it("keeps loading the open list when the other list answers first", async () => {
    const followers = deferred();
    const following = deferred();
    mockLoadFollowers.mockReturnValueOnce(followers.promise);
    mockLoadFollowing.mockReturnValueOnce(following.promise);

    const { rerender } = render(dialog({ type: "followers" }));
    rerender(dialog({ type: "following" }));

    await act(async () => followers.resolve(page(["Follower"])));

    expect(screen.queryByRole("link", { name: "Follower" })).not.toBeInTheDocument();

    await act(async () => following.resolve(page(["Followee"])));

    expect(screen.getByRole("link", { name: "Followee" })).toBeInTheDocument();
  });

  it("does not show the list loaded before while the open list loads", async () => {
    const following = deferred();
    mockLoadFollowers.mockResolvedValueOnce(page(["Follower"]));
    mockLoadFollowing.mockReturnValueOnce(following.promise);

    const { rerender } = render(dialog({ type: "followers" }));
    await screen.findByRole("link", { name: "Follower" });
    rerender(dialog({ type: "following" }));

    expect(screen.queryByRole("link", { name: "Follower" })).not.toBeInTheDocument();

    await act(async () => following.resolve(page(["Followee"])));

    expect(screen.getByRole("link", { name: "Followee" })).toBeInTheDocument();
  });

  it("shows the open profile's list when another profile's answer lands late", async () => {
    const first = deferred();
    const second = deferred();
    mockLoadFollowers
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);

    const { rerender } = render(dialog({ userId: 1 }));
    rerender(dialog({ userId: 2 }));

    await act(async () => second.resolve({ status: "private" }));
    await act(async () => first.resolve(page(["Ada"])));

    expect(screen.getByText("This account is private")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Ada" })).not.toBeInTheDocument();
  });

  it("drops an answer from before the dialog was closed and opened again", async () => {
    const beforeClosing = deferred();
    const afterReopening = deferred();
    mockLoadFollowers
      .mockReturnValueOnce(beforeClosing.promise)
      .mockReturnValueOnce(afterReopening.promise);

    const { rerender } = render(dialog());
    rerender(dialog({ open: false }));
    rerender(dialog());

    await act(async () => afterReopening.resolve(page(["Grace"])));
    await act(async () => beforeClosing.resolve(page(["Ada"])));

    expect(screen.getByRole("link", { name: "Grace" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Ada" })).not.toBeInTheDocument();
  });

  describe("unfollowing on your own Following list", () => {
    function ownFollowing() {
      return dialog({ isOwnProfile: true, type: "following" });
    }

    it("moves focus to the next row, else the previous, else the title, after the row goes", async () => {
      mockUnfollowUser.mockResolvedValue(unfollowed(false));
      mockLoadFollowing.mockResolvedValueOnce(page(["Ada", "Grace", "Linus"], null, true));

      render(ownFollowing());
      await screen.findByRole("link", { name: "Ada" });

      await unfollow("Grace");
      expect(screen.queryByRole("link", { name: "Grace" })).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Unfollow Linus" })).toHaveFocus();

      await unfollow("Linus");
      expect(screen.getByRole("button", { name: "Unfollow Ada" })).toHaveFocus();

      await unfollow("Ada");
      expect(screen.getByRole("heading", { name: "Following" })).toHaveFocus();
    });

    it("announces the unfollow once after the row is gone", async () => {
      mockUnfollowUser.mockResolvedValue(unfollowed(false));
      mockLoadFollowing.mockResolvedValueOnce(page(["Ada", "Grace"], null, true));

      render(ownFollowing());
      await screen.findByRole("link", { name: "Ada" });
      await unfollow("Ada");

      expect(screen.queryByRole("link", { name: "Ada" })).not.toBeInTheDocument();
      expect(timesAnnounced("Unfollowed Ada")).toBe(1);
      expect(mockToastAdd).not.toHaveBeenCalled();
    });

    it("leaves a mutual unfollow to the undo toast, so it is announced once", async () => {
      mockUnfollowUser.mockResolvedValue(unfollowed(true));
      mockLoadFollowing.mockResolvedValueOnce(page(["Ada", "Grace"], null, true));

      render(ownFollowing());
      await screen.findByRole("link", { name: "Ada" });
      await unfollow("Ada");

      expect(mockToastAdd).toHaveBeenCalledTimes(1);
      expect(mockToastAdd.mock.calls[0][0].title).toBe(
        "Unfollowed Ada. You can no longer message each other.",
      );
      expect(timesAnnounced("Unfollowed Ada")).toBe(0);
    });

    it("puts the person back in their place, following, when the unfollow is undone", async () => {
      mockUnfollowUser.mockResolvedValue(unfollowed(true));
      mockFollowUser.mockResolvedValue({
        success: true,
        type: "followed",
        user: {
          id: 1,
          viewerFollowsUser: true,
          userFollowsViewer: true,
          viewerSentFollowRequest: null,
          followerCount: 1,
          followingCount: 1,
        },
      });
      mockLoadFollowing.mockResolvedValueOnce(page(["Ada", "Grace"], null, true));

      render(ownFollowing());
      await screen.findByRole("link", { name: "Ada" });
      await unfollow("Ada");
      await undoFromToast();

      expect(mockFollowUser).toHaveBeenCalledWith(1);
      const names = screen
        .getAllByRole("listitem")
        .map((row) => row.querySelector("a:nth-of-type(1)")?.getAttribute("href"));
      expect(names).toEqual(["/user/ada", "/user/grace"]);
      expect(screen.getByRole("button", { name: "Unfollow Ada" })).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      expect(timesAnnounced("Now following Ada")).toBe(1);
    });

    it("keeps the person out of the list when the undo becomes a follow request", async () => {
      mockUnfollowUser.mockResolvedValue(unfollowed(true));
      mockFollowUser.mockResolvedValue({ success: true, type: "requested", requestId: "r1" });
      mockLoadFollowing.mockResolvedValueOnce(page(["Ada", "Grace"], null, true));

      render(ownFollowing());
      await screen.findByRole("link", { name: "Ada" });
      await unfollow("Ada");
      await undoFromToast();

      expect(screen.queryByRole("link", { name: "Ada" })).not.toBeInTheDocument();
      expect(timesAnnounced("Follow request sent to Ada")).toBe(1);
    });

    it("loads the next page instead of saying nobody is there when every loaded person is unfollowed", async () => {
      const intersect = stubIntersectionObserver();
      mockUnfollowUser.mockResolvedValue(unfollowed(false));
      mockLoadFollowing
        .mockResolvedValueOnce(page(["Ada"], "c1", true))
        .mockResolvedValueOnce(page(["Grace"], null, true));

      render(ownFollowing());
      await screen.findByRole("link", { name: "Ada" });
      await unfollow("Ada");

      expect(screen.queryByRole("link", { name: "Ada" })).not.toBeInTheDocument();
      expect(screen.queryByText("Not following anyone yet")).not.toBeInTheDocument();

      await intersect();

      expect(mockLoadFollowing).toHaveBeenLastCalledWith(7, "c1");
      expect(await screen.findByRole("link", { name: "Grace" })).toBeInTheDocument();
    });
  });
});

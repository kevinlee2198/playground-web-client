import { act, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import messages from "../../../messages/en.json";
import type { FollowListResult } from "@/lib/types/follow";

const { mockLoadFollowers, mockLoadFollowing } = vi.hoisted(() => ({
  mockLoadFollowers: vi.fn(),
  mockLoadFollowing: vi.fn(),
}));

vi.mock("@/app/[locale]/user/[username]/actions", () => ({
  loadFollowers: mockLoadFollowers,
  loadFollowing: mockLoadFollowing,
  removeFollower: vi.fn(),
  followUser: vi.fn(),
  unfollowUser: vi.fn(),
}));

vi.mock("@/components/profile/follow-request-actions", () => ({
  cancelFollowRequest: vi.fn(),
}));

vi.mock("@/components/ui/toast", () => ({
  toast: { add: vi.fn(), close: vi.fn() },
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

function page(names: string[], nextCursor: string | null = null): FollowListResult {
  return {
    status: "loaded",
    items: names.map((name, i) => ({
      id: `follow-${name}`,
      user: {
        id: i + 1,
        username: name.toLowerCase(),
        displayName: name,
        profilePicture: null,
        viewerFollowsUser: false,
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
}

function dialog({ open = true, type = "followers", userId = 7 }: DialogProps = {}) {
  return (
    <NextIntlClientProvider locale="en" messages={messages}>
      <FollowListDialog
        open={open}
        onOpenChange={vi.fn()}
        userId={userId}
        type={type}
        isOwnProfile={false}
      />
    </NextIntlClientProvider>
  );
}

describe("FollowListDialog", () => {
  beforeEach(() => {
    vi.clearAllMocks();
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

  it("says the account is private when the next page comes back hidden", async () => {
    let onIntersect: IntersectionObserverCallback = () => {};
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        constructor(callback: IntersectionObserverCallback) {
          onIntersect = callback;
        }
        observe() {}
        disconnect() {}
      },
    );
    mockLoadFollowers
      .mockResolvedValueOnce(page(["Ada"], "c1"))
      .mockResolvedValueOnce({ status: "private" });

    render(dialog());
    await screen.findByRole("link", { name: "Ada" });

    await act(async () => {
      onIntersect(
        [{ isIntersecting: true } as IntersectionObserverEntry],
        {} as IntersectionObserver,
      );
    });

    expect(mockLoadFollowers).toHaveBeenLastCalledWith(7, "c1");
    expect(await screen.findByText("This account is private")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Ada" })).not.toBeInTheDocument();
  });

  it("says the person is not found, with no retry, when they are gone", async () => {
    mockLoadFollowers.mockResolvedValueOnce({ status: "unavailable" });

    render(dialog());

    expect(await screen.findByText("User not found")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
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
});

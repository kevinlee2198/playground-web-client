import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FollowRequestsQuery } from "@/app/api/read/follow-requests/follow-requests.generated";
import type { ReadResult } from "@/lib/graphql/read-for";
import { stubIntersectionObserver } from "../../helpers/intersection-observer";

type FollowRequests = FollowRequestsQuery["followRequests"];
type Answer = ReadResult<FollowRequests>;

const {
  readFollowRequests,
  mockApproveFollowRequest,
  mockDeclineFollowRequest,
  mockToast,
} = vi.hoisted(() => ({
  readFollowRequests: vi.fn<(variables: unknown) => Promise<Answer>>(),
  mockApproveFollowRequest: vi.fn(),
  mockDeclineFollowRequest: vi.fn(),
  mockToast: { add: vi.fn() },
}));

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => {
    const map: Record<string, string> = {
      empty: "No pending follow requests",
      approve: "Approve",
      "actions.decline": "Decline",
      approved: "Approved",
      declined: "Declined",
      approveError: "Failed to approve request",
      declineError: "Failed to decline request",
      "errors.loadError": "Something went wrong",
      "actions.retry": "Try again",
      "pending.loading": "Loading…",
    };
    return map[key] ?? key;
  },
}));

vi.mock("@/app/api/read/follow-requests/read-follow-requests", () => ({ readFollowRequests }));

vi.mock("@/components/profile/follow-request-actions", () => ({
  approveFollowRequest: (...args: unknown[]) =>
    mockApproveFollowRequest(...args),
  declineFollowRequest: (...args: unknown[]) =>
    mockDeclineFollowRequest(...args),
}));

vi.mock("@/components/ui/toast", () => ({
  toast: mockToast,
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

vi.mock("@/components/ui/user-avatar", () => ({
  getInitials: () => "AB",
}));

import { FollowRequestsList } from "@/components/profile/follow-requests-list";

const lastPage = { hasNextPage: false, endCursor: null };
const nextPage = { hasNextPage: true, endCursor: "cursor-1" };

function requestsOf(numbers: number[], pageInfo: FollowRequests["pageInfo"] = lastPage): FollowRequests {
  return {
    edges: numbers.map((i) => ({
      cursor: `cursor-${i}`,
      node: {
        id: `req-${i}`,
        requester: {
          id: `user-${i}`,
          username: `user${i}`,
          displayName: `User ${i}`,
          profilePicture: null,
        },
        createdDate: "2026-12-01T00:00:00Z",
      },
    })),
    pageInfo,
  };
}

function listOf(firstPage: FollowRequests) {
  return <FollowRequestsList firstPage={firstPage} />;
}

describe("FollowRequestsList", () => {
  beforeEach(() => vi.resetAllMocks());
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("says so when there are no requests", () => {
    render(listOf(requestsOf([])));

    expect(screen.getByText("No pending follow requests")).toBeInTheDocument();
    expect(readFollowRequests).not.toHaveBeenCalled();
  });

  it("renders follow request items with avatar, display name, and username", () => {
    render(listOf(requestsOf([0, 1])));

    expect(screen.getByText("@user0")).toBeInTheDocument();
    expect(screen.getByText("User 1")).toBeInTheDocument();
    expect(screen.getByText("@user1")).toBeInTheDocument();
    expect(screen.getAllByText("AB")).toHaveLength(2);

    const user0Links = screen.getAllByRole("link").filter((link) =>
      link.getAttribute("href")?.includes("/user/user0"),
    );
    expect(user0Links.length).toBeGreaterThan(0);
  });

  it("links avatar and display name to user profile", () => {
    render(listOf(requestsOf([0])));

    const user0Links = screen
      .getAllByRole("link")
      .filter((link) => link.getAttribute("href") === "/user/user0");

    expect(user0Links).toHaveLength(2);
  });

  it("shows error toast on approve failure and keeps item in list", async () => {
    mockApproveFollowRequest.mockResolvedValue({ success: false });
    render(listOf(requestsOf([0])));

    fireEvent.click(screen.getByRole("button", { name: /Approve User 0/i }));

    await waitFor(() => {
      expect(mockToast.add).toHaveBeenCalledWith({ title: "Failed to approve request", type: "error" });
    });
    expect(screen.getByText("User 0")).toBeInTheDocument();
  });

  it("shows error toast on decline failure and keeps item in list", async () => {
    mockDeclineFollowRequest.mockResolvedValue({ success: false });
    render(listOf(requestsOf([0])));

    fireEvent.click(screen.getByRole("button", { name: /Decline User 0/i }));

    await waitFor(() => {
      expect(mockToast.add).toHaveBeenCalledWith({ title: "Failed to decline request", type: "error" });
    });
    expect(screen.getByText("User 0")).toBeInTheDocument();
  });

  it.each([
    ["approving", "Approve User 0", mockApproveFollowRequest, "Approved"],
    ["declining", "Decline User 0", mockDeclineFollowRequest, "Declined"],
  ])("says it worked and shows the new first page after %s", async (_what, button, decide, title) => {
    const decision = Promise.withResolvers<{ success: boolean }>();
    decide.mockReturnValue(decision.promise);
    const { rerender } = render(listOf(requestsOf([0, 1])));

    await act(async () => fireEvent.click(screen.getByRole("button", { name: button })));
    expect(screen.getByRole("button", { name: "Approve User 0" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Decline User 0" })).toBeDisabled();
    await act(async () => decision.resolve({ success: true }));

    expect(decide).toHaveBeenCalledExactlyOnceWith("req-0");
    expect(mockToast.add).toHaveBeenCalledExactlyOnceWith({ title });
    rerender(listOf(requestsOf([1])));

    expect(screen.queryByText("User 0")).not.toBeInTheDocument();
    expect(screen.getByText("User 1")).toBeInTheDocument();
  });

  it("says it is loading more in a status outside the list's live region, and adds the page", async () => {
    const { intersect } = stubIntersectionObserver();
    const answer = Promise.withResolvers<Answer>();
    readFollowRequests.mockReturnValueOnce(answer.promise);
    render(listOf(requestsOf([0, 1], nextPage)));
    const status = screen.getByRole("status");
    expect(status).toBeEmptyDOMElement();
    expect(status.closest("[aria-live]")).toBeNull();
    expect(screen.getByRole("list")).toHaveAttribute("aria-live", "polite");

    await intersect();

    expect(status).toHaveTextContent("Loading…");
    expect(readFollowRequests).toHaveBeenCalledExactlyOnceWith({ first: 20, after: "cursor-1" });

    await act(async () => answer.resolve({ kind: "loaded", data: requestsOf([2]) }));

    expect(status).toBeEmptyDOMElement();
    expect(status.nextElementSibling).toBeNull();
    expect(within(screen.getByRole("list")).getAllByRole("listitem")).toHaveLength(3);
  });

  it("keeps the requests when the next page fails, and the person's place after a retry", async () => {
    const { intersect } = stubIntersectionObserver();
    readFollowRequests
      .mockResolvedValueOnce({ kind: "failed" })
      .mockResolvedValueOnce({ kind: "loaded", data: requestsOf([2]) });
    render(listOf(requestsOf([0, 1], nextPage)));

    await intersect();

    const retry = await screen.findByRole("button", { name: "Try again" });
    expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong");
    expect(screen.getByText("User 1")).toBeInTheDocument();

    retry.focus();
    await act(async () => fireEvent.click(retry));

    expect(screen.getByText("User 2")).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")[1]).toHaveFocus();
  });
});

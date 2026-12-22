import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Profiler } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { stubIntersectionObserver } from "../../helpers/intersection-observer";

const {
  mockLoadFollowRequests,
  mockApproveFollowRequest,
  mockDeclineFollowRequest,
  mockToast,
} = vi.hoisted(() => {
  const mockLoadFollowRequests = vi.fn();
  const mockApproveFollowRequest = vi.fn();
  const mockDeclineFollowRequest = vi.fn();
  const mockToast = { add: vi.fn() };
  return {
    mockLoadFollowRequests,
    mockApproveFollowRequest,
    mockDeclineFollowRequest,
    mockToast,
  };
});

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => {
    const map: Record<string, string> = {
      title: "Follow Requests",
      empty: "No pending follow requests",
      approve: "Approve",
      decline: "Decline",
      approved: "Approved",
      declined: "Declined",
      approveError: "Failed to approve request",
      declineError: "Failed to decline request",
      loadError: "Something went wrong",
      retry: "Try again",
      loadingMore: "Loading more requests…",
    };
    return map[key] ?? key;
  },
}));

vi.mock("@/app/[locale]/settings/follow-requests/actions", () => ({
  loadFollowRequests: (...args: unknown[]) => mockLoadFollowRequests(...args),
}));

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

function makeFollowRequestsResponse(count: number) {
  return {
    edges: Array.from({ length: count }, (_, i) => ({
      cursor: `cursor-${i}`,
      node: {
        id: `req-${i}`,
        requester: {
          id: `user-${i}`,
          username: `user${i}`,
          displayName: `User ${i}`,
          profilePicture: null,
        },
        createdDate: new Date().toISOString(),
      },
    })),
    pageInfo: { hasNextPage: false, endCursor: null },
  };
}

async function renderAndWaitForLoad(count: number) {
  mockLoadFollowRequests.mockResolvedValue(makeFollowRequestsResponse(count));
  render(<FollowRequestsList headingId="follow-requests-heading" />);
  await waitFor(() => {
    expect(screen.getByText(`User 0`)).toBeInTheDocument();
  });
}

describe("FollowRequestsList", () => {
  beforeEach(() => vi.resetAllMocks());
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("shows loading skeleton on initial render", async () => {
    const firstPage = Promise.withResolvers<unknown>();
    mockLoadFollowRequests.mockReturnValue(firstPage.promise);

    const { container } = render(<FollowRequestsList headingId="follow-requests-heading" />);

    const skeleton = container.querySelector("[aria-busy='true']");
    expect(skeleton).toBeInTheDocument();
    expect(skeleton).toHaveAttribute("aria-label", "Follow Requests");
    await act(async () => firstPage.resolve(makeFollowRequestsResponse(0)));
  });

  it("shows empty state when no follow requests", async () => {
    mockLoadFollowRequests.mockResolvedValue(makeFollowRequestsResponse(0));
    render(<FollowRequestsList headingId="follow-requests-heading" />);

    await waitFor(() => {
      expect(screen.getByText("No pending follow requests")).toBeInTheDocument();
    });
  });

  it("renders follow request items with avatar, display name, and username", async () => {
    await renderAndWaitForLoad(2);

    expect(screen.getByText("@user0")).toBeInTheDocument();
    expect(screen.getByText("User 1")).toBeInTheDocument();
    expect(screen.getByText("@user1")).toBeInTheDocument();
    expect(screen.getAllByText("AB")).toHaveLength(2);

    const user0Links = screen.getAllByRole("link").filter((link) =>
      link.getAttribute("href")?.includes("/user/user0"),
    );
    expect(user0Links.length).toBeGreaterThan(0);
  });

  it("links avatar and display name to user profile", async () => {
    await renderAndWaitForLoad(1);

    const user0Links = screen
      .getAllByRole("link")
      .filter((link) => link.getAttribute("href") === "/user/user0");

    expect(user0Links).toHaveLength(2);
  });

  it("removes item from list on successful approve", async () => {
    mockApproveFollowRequest.mockResolvedValue({ success: true });
    await renderAndWaitForLoad(2);

    await act(async () =>
      fireEvent.click(screen.getByRole("button", { name: /Approve User 0/i })),
    );

    await waitFor(() => {
      expect(mockApproveFollowRequest).toHaveBeenCalledWith("req-0");
    });
    await waitFor(() => {
      expect(screen.queryByText("User 0")).not.toBeInTheDocument();
    });
    expect(screen.getByText("User 1")).toBeInTheDocument();
  });

  it("removes item from list on successful decline", async () => {
    mockDeclineFollowRequest.mockResolvedValue({ success: true });
    await renderAndWaitForLoad(2);

    await act(async () =>
      fireEvent.click(screen.getByRole("button", { name: /Decline User 1/i })),
    );

    await waitFor(() => {
      expect(mockDeclineFollowRequest).toHaveBeenCalledWith("req-1");
    });
    await waitFor(() => {
      expect(screen.queryByText("User 1")).not.toBeInTheDocument();
    });
    expect(screen.getByText("User 0")).toBeInTheDocument();
  });

  it("shows success toast on approve", async () => {
    mockApproveFollowRequest.mockResolvedValue({ success: true });
    await renderAndWaitForLoad(1);

    fireEvent.click(screen.getByRole("button", { name: /Approve User 0/i }));

    await waitFor(() => {
      expect(mockToast.add).toHaveBeenCalledWith({ title: "Approved" });
    });
  });

  it("shows success toast on decline", async () => {
    mockDeclineFollowRequest.mockResolvedValue({ success: true });
    await renderAndWaitForLoad(1);

    fireEvent.click(screen.getByRole("button", { name: /Decline User 0/i }));

    await waitFor(() => {
      expect(mockToast.add).toHaveBeenCalledWith({ title: "Declined" });
    });
  });

  it("shows error toast on approve failure and keeps item in list", async () => {
    mockApproveFollowRequest.mockResolvedValue({ success: false });
    await renderAndWaitForLoad(1);

    fireEvent.click(screen.getByRole("button", { name: /Approve User 0/i }));

    await waitFor(() => {
      expect(mockToast.add).toHaveBeenCalledWith({ title: "Failed to approve request", type: "error" });
    });
    expect(screen.getByText("User 0")).toBeInTheDocument();
  });

  it("shows error toast on decline failure and keeps item in list", async () => {
    mockDeclineFollowRequest.mockResolvedValue({ success: false });
    await renderAndWaitForLoad(1);

    fireEvent.click(screen.getByRole("button", { name: /Decline User 0/i }));

    await waitFor(() => {
      expect(mockToast.add).toHaveBeenCalledWith({ title: "Failed to decline request", type: "error" });
    });
    expect(screen.getByText("User 0")).toBeInTheDocument();
  });

  it("shows error state with retry button when load fails", async () => {
    mockLoadFollowRequests.mockResolvedValue(null);
    render(<FollowRequestsList headingId="follow-requests-heading" />);

    await waitFor(() => {
      expect(screen.getByText("Something went wrong")).toBeInTheDocument();
    });
    expect(screen.getByRole("button", { name: /Try again/i })).toBeInTheDocument();
  });

  it("says it is loading more requests in a status that was there, empty, before the next page started loading, and empties it after", async () => {
    const nextPage = Promise.withResolvers<unknown>();
    const { intersect } = stubIntersectionObserver();
    mockLoadFollowRequests
      .mockResolvedValueOnce({
        ...makeFollowRequestsResponse(1),
        pageInfo: { hasNextPage: true, endCursor: "cursor-0" },
      })
      .mockReturnValueOnce(nextPage.promise);
    render(<FollowRequestsList headingId="follow-requests-heading" />);
    await screen.findByText("User 0");
    const status = screen.getByRole("status");
    expect(status).toBeEmptyDOMElement();

    await intersect();

    await waitFor(() => expect(status).toHaveTextContent("Loading more requests…"));
    expect(screen.getByRole("status")).toBe(status);
    expect(mockLoadFollowRequests).toHaveBeenLastCalledWith(20, "cursor-0");

    await act(async () => nextPage.resolve(makeFollowRequestsResponse(0)));
    await waitFor(() => expect(status).toBeEmptyDOMElement());
  });

  it("never shows the list together with a loading text while no next page is loading", async () => {
    stubIntersectionObserver();
    const firstPage = Promise.withResolvers<unknown>();
    mockLoadFollowRequests.mockReturnValueOnce(firstPage.promise);
    const listWithLoadingText: boolean[] = [];
    render(
      <Profiler
        id="follow-requests"
        onRender={() => {
          const text = document.body.textContent ?? "";
          listWithLoadingText.push(
            text.includes("User 0") && text.includes("Loading more requests…"),
          );
        }}
      >
        <FollowRequestsList headingId="follow-requests-heading" />
      </Profiler>,
    );

    await act(async () =>
      firstPage.resolve({
        ...makeFollowRequestsResponse(1),
        pageInfo: { hasNextPage: true, endCursor: "cursor-0" },
      }),
    );

    expect(screen.getByText("User 0")).toBeInTheDocument();
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
    expect(listWithLoadingText).not.toContain(true);
  });

  it("asks for each page once while an approval holds back the page that just arrived", async () => {
    const { intersect, intersectIfObserved } = stubIntersectionObserver();
    const approval = Promise.withResolvers<{ success: boolean }>();
    mockApproveFollowRequest.mockReturnValue(approval.promise);
    const secondPage = Promise.withResolvers<unknown>();
    mockLoadFollowRequests
      .mockResolvedValueOnce({
        ...makeFollowRequestsResponse(1),
        pageInfo: { hasNextPage: true, endCursor: "cursor-0" },
      })
      .mockReturnValueOnce(secondPage.promise)
      .mockResolvedValue({ edges: [], pageInfo: { hasNextPage: false, endCursor: null } });
    render(<FollowRequestsList headingId="follow-requests-heading" />);
    await screen.findByText("User 0");

    await intersect();
    fireEvent.click(screen.getByRole("button", { name: "Approve User 0" }));
    await act(async () =>
      secondPage.resolve({
        edges: [
          {
            cursor: "cursor-1",
            node: {
              id: "req-late",
              requester: { id: "user-late", username: "late", displayName: "Late Arrival", profilePicture: null },
              createdDate: new Date().toISOString(),
            },
          },
        ],
        pageInfo: { hasNextPage: true, endCursor: "cursor-1" },
      }),
    );
    intersectIfObserved();
    await act(async () => approval.resolve({ success: true }));

    expect(await screen.findAllByText("Late Arrival")).toHaveLength(1);
    expect(mockLoadFollowRequests.mock.calls).toEqual([
      [20, undefined],
      [20, "cursor-0"],
    ]);

    await intersect();

    expect(mockLoadFollowRequests).toHaveBeenLastCalledWith(20, "cursor-1");
  });

  it("starts loading the next page 100px before the end of the list, as the other lists do", async () => {
    stubIntersectionObserver();
    mockLoadFollowRequests.mockResolvedValue({
      ...makeFollowRequestsResponse(1),
      pageInfo: { hasNextPage: true, endCursor: "cursor-0" },
    });

    render(<FollowRequestsList headingId="follow-requests-heading" />);
    await screen.findByText("User 0");

    await waitFor(() =>
      expect(IntersectionObserver).toHaveBeenLastCalledWith(expect.any(Function), {
        rootMargin: "100px",
      }),
    );
  });

  it("keeps its loading status outside the list's live region", async () => {
    stubIntersectionObserver();
    mockLoadFollowRequests.mockResolvedValue({
      ...makeFollowRequestsResponse(1),
      pageInfo: { hasNextPage: true, endCursor: "cursor-0" },
    });

    render(<FollowRequestsList headingId="follow-requests-heading" />);
    await screen.findByText("User 0");

    expect(screen.getByRole("status").closest("[aria-live]")).toBeNull();
    expect(screen.getByRole("list")).toHaveAttribute("aria-live", "polite");
  });

  it("retries loading when retry button is clicked after error", async () => {
    mockLoadFollowRequests
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(makeFollowRequestsResponse(1));

    render(<FollowRequestsList headingId="follow-requests-heading" />);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Try again/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /Try again/i }));

    await waitFor(() => {
      expect(screen.getByText("User 0")).toBeInTheDocument();
    });
    expect(mockLoadFollowRequests).toHaveBeenCalledTimes(2);
  });
});

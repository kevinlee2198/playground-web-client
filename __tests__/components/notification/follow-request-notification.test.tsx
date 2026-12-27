import { fireEvent, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithMessages } from "../../helpers/render-with-messages";

const {
  mockApproveFollowRequest,
  mockDeclineFollowRequest,
  mockToast,
  mockOnMarkAsRead,
} = vi.hoisted(() => {
  const mockApproveFollowRequest = vi.fn();
  const mockDeclineFollowRequest = vi.fn();
  const mockToast = { add: vi.fn() };
  const mockOnMarkAsRead = vi.fn().mockResolvedValue(undefined);
  return {
    mockApproveFollowRequest,
    mockDeclineFollowRequest,
    mockToast,
    mockOnMarkAsRead,
  };
});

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
    children,
    href,
    ...props
  }: {
    children: ReactNode;
    href: string;
    [key: string]: unknown;
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

import { NotificationItem } from "@/components/notification/notification-item";
import type {
  NotificationEntry_FollowRequestApprovedNotification_Fragment as FollowRequestApprovedNotification,
  NotificationEntry_FollowRequestReceivedNotification_Fragment as FollowRequestReceivedNotification,
} from "@/components/notification/notification-item.generated";

function makeReceivedNotification(
  overrides: Partial<FollowRequestReceivedNotification> = {},
): FollowRequestReceivedNotification {
  return {
    __typename: "FollowRequestReceivedNotification" as const,
    id: "notif-1",
    isRead: false,
    createdDate: new Date().toISOString(),
    requester: { username: "alice", displayName: "Alice" },
    followRequest: { id: "req-1" },
    ...overrides,
  };
}

function makeApprovedNotification(
  overrides: Partial<FollowRequestApprovedNotification> = {},
): FollowRequestApprovedNotification {
  return {
    __typename: "FollowRequestApprovedNotification" as const,
    id: "notif-2",
    isRead: false,
    createdDate: new Date().toISOString(),
    approver: { username: "bob", displayName: "Bob" },
    ...overrides,
  };
}

function renderReceived(
  overrides: Partial<FollowRequestReceivedNotification> = {},
) {
  return renderWithMessages(
    <NotificationItem
      notification={makeReceivedNotification(overrides)}
      onMarkAsRead={mockOnMarkAsRead}
    />,
  );
}

beforeEach(() => {
  mockOnMarkAsRead.mockClear();
});

describe("FollowRequestReceivedNotification", () => {
  it("renders title and requester display name", () => {
    renderReceived();

    expect(screen.getByText("Follow Request")).toBeInTheDocument();
    expect(screen.getByText(/Alice/)).toBeInTheDocument();
  });

  it("shows Approve and Decline buttons when followRequest is present", () => {
    renderReceived();

    expect(screen.getByRole("button", { name: /Approve Alice/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Decline Alice/i })).toBeInTheDocument();
  });

  it("calls approveFollowRequest with the request ID on Approve click", async () => {
    mockApproveFollowRequest.mockResolvedValue({ success: true });
    renderReceived();

    fireEvent.click(screen.getByRole("button", { name: /Approve Alice/i }));

    await waitFor(() => {
      expect(mockApproveFollowRequest).toHaveBeenCalledWith("req-1");
    });
  });

  it("calls declineFollowRequest with the request ID on Decline click", async () => {
    mockDeclineFollowRequest.mockResolvedValue({ success: true });
    renderReceived();

    fireEvent.click(screen.getByRole("button", { name: /Decline Alice/i }));

    await waitFor(() => {
      expect(mockDeclineFollowRequest).toHaveBeenCalledWith("req-1");
    });
  });

  it("shows Approved text and hides buttons after successful approve", async () => {
    mockApproveFollowRequest.mockResolvedValue({ success: true });
    renderReceived();

    fireEvent.click(screen.getByRole("button", { name: /Approve Alice/i }));

    await waitFor(() => {
      expect(screen.getByText("Approved")).toBeInTheDocument();
    });
    expect(screen.queryByRole("button", { name: /Approve Alice/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Decline Alice/i })).not.toBeInTheDocument();
  });

  it("shows Declined text and hides buttons after successful decline", async () => {
    mockDeclineFollowRequest.mockResolvedValue({ success: true });
    renderReceived();

    fireEvent.click(screen.getByRole("button", { name: /Decline Alice/i }));

    await waitFor(() => {
      expect(screen.getByText("Declined")).toBeInTheDocument();
    });
    expect(screen.queryByRole("button", { name: /Approve Alice/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Decline Alice/i })).not.toBeInTheDocument();
  });

  it.each([
    ["Approve", "Approved", mockApproveFollowRequest],
    ["Decline", "Declined", mockDeclineFollowRequest],
  ])("%s marks the notification read once the server has answered", async (action, done, request) => {
    const answer = Promise.withResolvers<{ success: boolean }>();
    request.mockReturnValue(answer.promise);
    renderReceived();

    fireEvent.click(screen.getByRole("button", { name: `${action} Alice` }));
    await waitFor(() => expect(request).toHaveBeenCalled());
    expect(mockOnMarkAsRead).not.toHaveBeenCalled();
    answer.resolve({ success: true });

    expect(await screen.findByText(done)).toBeInTheDocument();
    expect(mockOnMarkAsRead).toHaveBeenCalledExactlyOnceWith("notif-1");
  });

  it("does not mark a notification that is already read again", async () => {
    mockApproveFollowRequest.mockResolvedValue({ success: true });
    renderReceived({ isRead: true });

    fireEvent.click(screen.getByRole("button", { name: "Approve Alice" }));

    expect(await screen.findByText("Approved")).toBeInTheDocument();
    expect(mockOnMarkAsRead).not.toHaveBeenCalled();
  });

  it("shows error toast when approve fails", async () => {
    mockApproveFollowRequest.mockResolvedValue({ success: false });
    renderReceived();

    fireEvent.click(screen.getByRole("button", { name: /Approve Alice/i }));

    await waitFor(() => {
      expect(mockToast.add).toHaveBeenCalledWith({ title: "Failed to approve request", type: "error" });
    });
    expect(mockOnMarkAsRead).not.toHaveBeenCalled();
  });

  it("shows error toast when decline fails", async () => {
    mockDeclineFollowRequest.mockResolvedValue({ success: false });
    renderReceived();

    fireEvent.click(screen.getByRole("button", { name: /Decline Alice/i }));

    await waitFor(() => {
      expect(mockToast.add).toHaveBeenCalledWith({ title: "Failed to decline request", type: "error" });
    });
    expect(mockOnMarkAsRead).not.toHaveBeenCalled();
  });

  it("shows 'Request no longer available' when followRequest is null", () => {
    renderReceived({ followRequest: null });

    expect(screen.getByText("Request no longer available")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Approve/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Decline/i })).not.toBeInTheDocument();
  });

  it.each(["Approve", "Decline"])("%s button prevents event propagation", (action) => {
    mockApproveFollowRequest.mockResolvedValue({ success: true });
    mockDeclineFollowRequest.mockResolvedValue({ success: true });
    renderReceived();

    const button = screen.getByRole("button", { name: new RegExp(`${action} Alice`, "i") });
    const clickEvent = new MouseEvent("click", { bubbles: true, cancelable: true });
    const stopPropagationSpy = vi.spyOn(clickEvent, "stopPropagation");

    button.dispatchEvent(clickEvent);

    expect(stopPropagationSpy).toHaveBeenCalled();
  });

  it("disables both buttons while action is pending", async () => {
    let resolveApprove!: (value: unknown) => void;
    mockApproveFollowRequest.mockReturnValue(
      new Promise((resolve) => {
        resolveApprove = resolve;
      }),
    );

    renderReceived();

    const approveButton = screen.getByRole("button", { name: /Approve Alice/i });
    const declineButton = screen.getByRole("button", { name: /Decline Alice/i });

    fireEvent.click(approveButton);

    await waitFor(() => {
      expect(approveButton).toBeDisabled();
    });
    expect(declineButton).toBeDisabled();

    resolveApprove({ success: true });

    await waitFor(() => {
      expect(screen.getByText("Approved")).toBeInTheDocument();
    });
    expect(screen.queryByRole("button", { name: /Approve Alice/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Decline Alice/i })).not.toBeInTheDocument();
  });

  it("approve button click does not trigger parent click handler", async () => {
    mockApproveFollowRequest.mockResolvedValue({ success: true });
    const parentClick = vi.fn();

    renderWithMessages(
      <div onClick={parentClick}>
        <NotificationItem
          notification={makeReceivedNotification()}
          onMarkAsRead={mockOnMarkAsRead}
        />
      </div>,
    );

    fireEvent.click(screen.getByRole("button", { name: /Approve Alice/i }));

    expect(parentClick).not.toHaveBeenCalled();
  });

  it.each(["Approve", "Decline"])("%s button has aria-label with the display name", (action) => {
    renderReceived();

    expect(
      screen.getByRole("button", { name: new RegExp(`${action} Alice`, "i") }),
    ).toHaveAttribute("aria-label", `${action} Alice`);
  });
});

describe("FollowRequestApprovedNotification", () => {
  it("renders title and approver display name", () => {
    renderWithMessages(
      <NotificationItem
        notification={makeApprovedNotification()}
        onMarkAsRead={mockOnMarkAsRead}
      />,
    );

    expect(screen.getByText("Follow Request Approved")).toBeInTheDocument();
    expect(screen.getByText(/Bob/)).toBeInTheDocument();
  });

  it("does not show Approve or Decline buttons", () => {
    renderWithMessages(
      <NotificationItem
        notification={makeApprovedNotification()}
        onMarkAsRead={mockOnMarkAsRead}
      />,
    );

    expect(screen.queryByRole("button", { name: /Approve/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Decline/i })).not.toBeInTheDocument();
  });

  it("links to the approver's profile", () => {
    renderWithMessages(
      <NotificationItem
        notification={makeApprovedNotification()}
        onMarkAsRead={mockOnMarkAsRead}
      />,
    );

    expect(screen.getByRole("link")).toHaveAttribute("href", "/user/bob");
  });

  it("is marked as read when it is opened", () => {
    renderWithMessages(
      <NotificationItem
        notification={makeApprovedNotification()}
        onMarkAsRead={mockOnMarkAsRead}
      />,
    );

    fireEvent.click(screen.getByRole("link"));

    expect(mockOnMarkAsRead).toHaveBeenCalledExactlyOnceWith("notif-2");
  });
});

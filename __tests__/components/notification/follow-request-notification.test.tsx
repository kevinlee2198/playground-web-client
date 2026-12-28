import { fireEvent, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithMessages } from "../../helpers/render-with-messages";

const {
  mockApproveFollowRequest,
  mockDeclineFollowRequest,
  mockToast,
} = vi.hoisted(() => {
  const mockApproveFollowRequest = vi.fn();
  const mockDeclineFollowRequest = vi.fn();
  const mockToast = { add: vi.fn() };
  return {
    mockApproveFollowRequest,
    mockDeclineFollowRequest,
    mockToast,
  };
});

vi.mock("@/components/auth/page-person", () => ({ usePageSubject: () => "me" }));

vi.mock("@/components/profile/actions", () => ({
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

const WORKED = { kind: "worked", data: {} };
const readAgain = vi.fn();

beforeEach(() => vi.clearAllMocks());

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
      isNew={false}
      readAgain={readAgain}
    />,
  );
}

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
    mockApproveFollowRequest.mockResolvedValue(WORKED);
    renderReceived();

    fireEvent.click(screen.getByRole("button", { name: /Approve Alice/i }));

    await waitFor(() => {
      expect(mockApproveFollowRequest).toHaveBeenCalledWith("me", "req-1");
    });
  });

  it("calls declineFollowRequest with the request ID on Decline click", async () => {
    mockDeclineFollowRequest.mockResolvedValue(WORKED);
    renderReceived();

    fireEvent.click(screen.getByRole("button", { name: /Decline Alice/i }));

    await waitFor(() => {
      expect(mockDeclineFollowRequest).toHaveBeenCalledWith("me", "req-1");
    });
  });

  it("shows Approved text and hides buttons after successful approve", async () => {
    mockApproveFollowRequest.mockResolvedValue(WORKED);
    renderReceived();

    fireEvent.click(screen.getByRole("button", { name: /Approve Alice/i }));

    await waitFor(() => {
      expect(screen.getByText("Approved")).toBeInTheDocument();
    });
    expect(screen.queryByRole("button", { name: /Approve Alice/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Decline Alice/i })).not.toBeInTheDocument();
  });

  it("shows Declined text and hides buttons after successful decline", async () => {
    mockDeclineFollowRequest.mockResolvedValue(WORKED);
    renderReceived();

    fireEvent.click(screen.getByRole("button", { name: /Decline Alice/i }));

    await waitFor(() => {
      expect(screen.getByText("Declined")).toBeInTheDocument();
    });
    expect(screen.queryByRole("button", { name: /Approve Alice/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Decline Alice/i })).not.toBeInTheDocument();
  });

  it.each(["Approve", "Decline"])(
    "says so and reads the bell again when %s is no longer possible",
    async (name) => {
      const refused = {
        kind: "refused",
        error: { __typename: "RefusedError", reference: "reference-1" },
      };
      mockApproveFollowRequest.mockResolvedValue(refused);
      mockDeclineFollowRequest.mockResolvedValue(refused);
      renderReceived();

      fireEvent.click(screen.getByRole("button", { name: `${name} Alice` }));

      await waitFor(() => expect(readAgain).toHaveBeenCalledOnce());
      expect(mockToast.add).toHaveBeenCalledExactlyOnceWith({
        title: "That's no longer possible. This page now shows the latest.",
        type: "error",
      });
    },
  );

  it("keeps the buttons and reads nothing when approving went wrong", async () => {
    mockApproveFollowRequest.mockResolvedValue({ kind: "failed" });
    renderReceived();

    fireEvent.click(screen.getByRole("button", { name: "Approve Alice" }));

    await waitFor(() =>
      expect(mockToast.add).toHaveBeenCalledExactlyOnceWith({
        title: "Something went wrong. Try again.",
        type: "error",
      }),
    );
    expect(screen.getByRole("button", { name: "Approve Alice" })).toBeEnabled();
    expect(readAgain).not.toHaveBeenCalled();
  });

  it("shows 'Request no longer available' when followRequest is null", () => {
    renderReceived({ followRequest: null });

    expect(screen.getByText("Request no longer available")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Approve/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Decline/i })).not.toBeInTheDocument();
  });

  it.each(["Approve", "Decline"])("%s button prevents event propagation", (action) => {
    mockApproveFollowRequest.mockResolvedValue(WORKED);
    mockDeclineFollowRequest.mockResolvedValue(WORKED);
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

    resolveApprove(WORKED);

    await waitFor(() => {
      expect(screen.getByText("Approved")).toBeInTheDocument();
    });
    expect(screen.queryByRole("button", { name: /Approve Alice/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Decline Alice/i })).not.toBeInTheDocument();
  });

  it("approve button click does not trigger parent click handler", async () => {
    mockApproveFollowRequest.mockResolvedValue(WORKED);
    const parentClick = vi.fn();

    renderWithMessages(
      <div onClick={parentClick}>
        <NotificationItem
          notification={makeReceivedNotification()}
          isNew={false}
          readAgain={readAgain}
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
        isNew={false}
        readAgain={readAgain}
      />,
    );

    expect(screen.getByText("Follow Request Approved")).toBeInTheDocument();
    expect(screen.getByText(/Bob/)).toBeInTheDocument();
  });

  it("does not show Approve or Decline buttons", () => {
    renderWithMessages(
      <NotificationItem
        notification={makeApprovedNotification()}
        isNew={false}
        readAgain={readAgain}
      />,
    );

    expect(screen.queryByRole("button", { name: /Approve/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Decline/i })).not.toBeInTheDocument();
  });

  it("links to the approver's profile", () => {
    renderWithMessages(
      <NotificationItem
        notification={makeApprovedNotification()}
        isNew={false}
        readAgain={readAgain}
      />,
    );

    expect(screen.getByRole("link")).toHaveAttribute("href", "/user/bob");
  });
});

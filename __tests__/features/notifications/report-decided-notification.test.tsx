import { screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { NotificationItem } from "@/features/notifications/notification-item";
import { renderWithMessages } from "../../helpers/render-with-messages";

vi.mock("@/features/people/actions", () => ({
  approveFollowRequest: vi.fn(),
  declineFollowRequest: vi.fn(),
}));

it.each([
  [true, "We looked at your report and took action."],
  [false, "We looked at your report and took no action."],
])("a decided report, action taken: %s, says so and leads nowhere", (actionTaken, sentence) => {
  renderWithMessages(
    <NotificationItem
      notification={{
        __typename: "ReportDecidedNotification",
        id: "notif-1",
        isRead: false,
        createdDate: new Date().toISOString(),
        actionTaken,
      }}
      isNew={false}
      readAgain={vi.fn()}
    />,
  );

  expect(screen.getByText(sentence)).toBeInTheDocument();
  expect(screen.queryByRole("link")).not.toBeInTheDocument();
});

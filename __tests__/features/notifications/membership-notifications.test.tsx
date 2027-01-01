import { fireEvent, screen, waitFor } from "@testing-library/react";
import type { ComponentProps } from "react";
import { beforeEach, expect, it, vi } from "vitest";

vi.mock("@/features/membership/actions", () => ({
  acceptInvitation: vi.fn(),
  declineInvitation: vi.fn(),
}));
vi.mock("@/features/people/actions", () => ({
  approveFollowRequest: vi.fn(),
  declineFollowRequest: vi.fn(),
}));
vi.mock("@/components/auth/page-person", () => ({ usePageSubject: () => "me" }));
vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn() } }));
vi.mock("@/i18n/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ replace: vi.fn() }),
  Link: ({ onNavigate: _, ...props }: ComponentProps<"a"> & { onNavigate?: () => void }) => (
    <a {...props} />
  ),
}));

import { toast } from "@/components/ui/toast";
import { acceptInvitation, declineInvitation } from "@/features/membership/actions";
import { NotificationItem } from "@/features/notifications/notification-item";
import type { NotificationEntryFragment } from "@/features/notifications/notification-item.generated";
import {
  mockInvitationNotification,
  TUESDAY_HOOPS,
} from "../../../tests/fixtures/mock-data/membership-notifications";
import { renderWithMessages } from "../../helpers/render-with-messages";

const readAgain = vi.fn();

beforeEach(() => vi.resetAllMocks());

function renderEntry(notification: NotificationEntryFragment) {
  const { container } = renderWithMessages(
    <NotificationItem notification={notification} isNew={false} readAgain={readAgain} />,
  );
  return container;
}

const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

it.each([
  ["by name", { inviter: { name: "Ada" } }, "Ada invited you to Tuesday Hoops"],
  ["across a block", { inviter: { name: null } }, "You were invited to Tuesday Hoops"],
  [
    "to something that is gone",
    { community: null, invitation: null },
    "Ada invited you to a group or a league",
  ],
])("an invitation %s has its sentence", (_case, overrides, sentence) => {
  expect(renderEntry(mockInvitationNotification(overrides))).toHaveTextContent(sentence);
});

it("joins from the entry, says so, and leads to the group", async () => {
  vi.mocked(acceptInvitation).mockResolvedValue({
    kind: "worked",
    data: { __typename: "AcceptInvitationResponse" },
  });
  renderEntry(mockInvitationNotification());
  expect(screen.queryByRole("link")).not.toBeInTheDocument();

  press("Join Tuesday Hoops");

  expect(await screen.findByText("You joined")).toBeInTheDocument();
  const link = screen.getByRole("link", { name: "Go to Tuesday Hoops" });
  expect(link).toHaveAttribute("href", "/group/group-1");
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
  expect(acceptInvitation).toHaveBeenCalledExactlyOnceWith("me", "invitation-1");
});

it("declines from the entry, and leads nowhere", async () => {
  vi.mocked(declineInvitation).mockResolvedValue({
    kind: "worked",
    data: { __typename: "DeclineInvitationResponse" },
  });
  renderEntry(mockInvitationNotification());

  press("Decline Tuesday Hoops");

  expect(await screen.findByText("Declined")).toBeInTheDocument();
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
  expect(screen.queryByRole("link")).not.toBeInTheDocument();
  expect(declineInvitation).toHaveBeenCalledExactlyOnceWith("me", "invitation-1");
});

it("reads the list again when the invitation is not open any more", async () => {
  vi.mocked(acceptInvitation).mockResolvedValue({
    kind: "refused",
    error: { __typename: "RefusedError", reference: "r-1" },
  });
  renderEntry(mockInvitationNotification());

  press("Join Tuesday Hoops");

  await waitFor(() => expect(readAgain).toHaveBeenCalledOnce());
  expect(toast.add).toHaveBeenCalledOnce();
});

it("an invitation that is not open says so, and still leads to the league", () => {
  renderEntry(
    mockInvitationNotification({
      community: { id: "7", kind: "LEAGUE", name: "Autumn League" },
      invitation: null,
    }),
  );

  expect(screen.getByText("Already answered or withdrawn")).toBeInTheDocument();
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Go to Autumn League" })).toHaveAttribute(
    "href",
    "/league/7",
  );
});

it("an organization has no page to lead to", () => {
  renderEntry(
    mockInvitationNotification({
      community: { ...TUESDAY_HOOPS, kind: "ORGANIZATION" },
      invitation: null,
    }),
  );

  expect(screen.queryByRole("link")).not.toBeInTheDocument();
});

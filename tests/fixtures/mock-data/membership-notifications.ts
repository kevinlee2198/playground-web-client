import type { NotificationEntry_InvitationReceivedNotification_Fragment as InvitationNotification } from "@/features/notifications/notification-item.generated";

export const TUESDAY_HOOPS = { id: "group-1", kind: "GROUP", name: "Tuesday Hoops" } as const;
export const AUTUMN_LEAGUE = { id: "7", kind: "LEAGUE", name: "Autumn League" } as const;

export function mockInvitationNotification(
  overrides: Partial<InvitationNotification> = {},
): InvitationNotification {
  return {
    __typename: "InvitationReceivedNotification",
    id: "notif-invited",
    isRead: true,
    createdDate: "2026-12-26T09:00:00.123456Z",
    community: TUESDAY_HOOPS,
    invitation: { id: "invitation-1" },
    inviter: { name: "Ada" },
    ...overrides,
  };
}

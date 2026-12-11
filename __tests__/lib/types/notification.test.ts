import { describe, expect, it } from "vitest";
import { isKnownNotificationType } from "@/lib/types/notification";

const base = { id: "n1", isRead: false, createdDate: "2026-12-10T00:00:00Z" };

describe("isKnownNotificationType", () => {
  it.each([
    "NewFollowerNotification",
    "GameStartedNotification",
    "AddedToGameNotification",
    "GameInvitationReceivedNotification",
    "FollowRequestReceivedNotification",
    "FollowRequestApprovedNotification",
  ])("accepts %s", (__typename) => {
    expect(isKnownNotificationType({ ...base, __typename })).toBe(true);
  });

  it("rejects a type the client does not render", () => {
    expect(
      isKnownNotificationType({ ...base, __typename: "GameReminderNotification" }),
    ).toBe(false);
  });
});

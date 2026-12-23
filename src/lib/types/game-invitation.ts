import type { InvitationSendResultFragment } from "@/components/game/invite-users-dialog.generated";

export interface SendInvitationsResult {
  success: boolean;
  results?: InvitationSendResultFragment[];
  errorType?: string;
  message?: string;
}

export interface InvitationActionResult {
  success: boolean;
  errorType?: string;
  message?: string;
}

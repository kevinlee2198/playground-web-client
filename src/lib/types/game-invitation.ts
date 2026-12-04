import type { GameInvitationStatus } from "@/lib/constants";

export interface InvitationUserRef {
  id: number;
  displayName: string;
  username: string;
}

export interface GameInvitation {
  id: string;
  inviter: InvitationUserRef;
  invitee: InvitationUserRef;
  status: GameInvitationStatus;
  acceptedDate: string | null;
  createdDate: string;
}

export interface ViewerGameInvitation {
  id: string;
  status: GameInvitationStatus;
  inviter: {
    id: number;
    displayName: string;
  };
}

export interface SendInvitationResult {
  success: boolean;
  invitation?: { id: string; status: GameInvitationStatus };
  errorType?: string;
  message?: string;
}

export interface GameInvitationBulkItemResult {
  userId: number;
  invitation: { id: string; status: GameInvitationStatus } | null;
  error: { message: string } | null;
}

export interface SendInvitationsResult {
  success: boolean;
  results?: GameInvitationBulkItemResult[];
  errorType?: string;
  message?: string;
}

export interface InvitationActionResult {
  success: boolean;
  errorType?: string;
  message?: string;
}

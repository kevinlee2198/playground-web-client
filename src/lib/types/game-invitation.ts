import type { GameInvitationStatus } from "@/graphql/enums.generated";
import type { HiddenUser } from "@/lib/types/game";

export interface InvitationUserRef {
  id: string;
  displayName: string;
  username: string;
}

export interface GameInvitation {
  id: string;
  inviter: InvitationUserRef | null;
  invitee: (InvitationUserRef & { __typename: "User" }) | HiddenUser;
  status: GameInvitationStatus;
  acceptedDate: string | null;
  createdDate: string;
}

export interface ViewerGameInvitation {
  id: string;
  status: GameInvitationStatus;
  inviter: {
    id: string;
    displayName: string;
  } | null;
}

export interface SendInvitationResult {
  success: boolean;
  invitation?: { id: string; status: GameInvitationStatus };
  errorType?: string;
  message?: string;
}

export interface GameInvitationBulkItemResult {
  userId: string;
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

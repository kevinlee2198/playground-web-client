import { vi } from "vitest";

vi.mock("@/lib/graphql/access-token", () => import("../../helpers/accepted-token"));
vi.mock("@/lib/env", () => ({ env: { API_SERVER_URL: "http://backend" } }));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));

import {
  AcceptGameInvitationDocument,
  CancelGameInvitationDocument,
  DeclineGameInvitationDocument,
  SendGameInvitationsDocument,
} from "@/features/game-page/game-invitations.generated";
import {
  acceptGameInvitation,
  cancelGameInvitation,
  declineGameInvitation,
  sendGameInvitations,
} from "@/features/game-page/invitation-actions";
import type { GameInvitationFragment } from "@/features/game-page/invite-users-dialog.generated";
import { GameInvitationStatus } from "@/graphql/enums.generated";
import { describeChange, stubBackend } from "../../helpers/game-action";

stubBackend();

const invitation: GameInvitationFragment = {
  id: "i1",
  status: GameInvitationStatus.PENDING,
  invitee: { __typename: "User", id: "10", displayName: "Bob J", username: "bob" },
};

describeChange("sendGameInvitations", {
  call: (owner) => sendGameInvitations(owner, "7", ["10", "11"]),
  document: SendGameInvitationsDocument,
  answer: {
    sendGameInvitations: {
      __typename: "SendGameInvitationsResponse",
      invitations: [invitation],
      notInvited: ["11"],
    },
  },
  input: { gameId: "7", userIds: ["10", "11"] },
  refreshes: false,
});

describeChange("acceptGameInvitation", {
  call: (owner) => acceptGameInvitation(owner, "i1"),
  document: AcceptGameInvitationDocument,
  answer: { acceptGameInvitation: { __typename: "AcceptGameInvitationResponse" } },
  input: { invitationId: "i1" },
});

describeChange("declineGameInvitation", {
  call: (owner) => declineGameInvitation(owner, "i1"),
  document: DeclineGameInvitationDocument,
  answer: { declineGameInvitation: { __typename: "DeclineGameInvitationResponse" } },
  input: { invitationId: "i1" },
});

describeChange("cancelGameInvitation", {
  call: (owner) => cancelGameInvitation(owner, "i1"),
  document: CancelGameInvitationDocument,
  answer: { cancelGameInvitation: { __typename: "CancelGameInvitationResponse" } },
  input: { invitationId: "i1" },
});

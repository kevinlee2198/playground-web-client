import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/graphql/auth-headers", () => ({
  getAuthHeaders: vi.fn().mockResolvedValue({ Authorization: "Bearer token" }),
}));
vi.mock("@/lib/env", () => ({ env: { API_SERVER_URL: "http://backend" } }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import {
  AcceptGameInvitationDocument,
  CancelGameInvitationDocument,
  DeclineGameInvitationDocument,
  GameInvitationsDocument,
  SendGameInvitationsDocument,
} from "@/app/[locale]/game/game-invitations.generated";
import {
  acceptGameInvitation,
  cancelGameInvitation,
  declineGameInvitation,
  loadGameInvitations,
  sendGameInvitations,
} from "@/app/[locale]/game/invitation-actions";
import type { InvitationSendResultFragment } from "@/components/game/invite-users-dialog.generated";
import { GameInvitationStatus } from "@/graphql/enums.generated";
import {
  answerWith,
  describeMutation,
  failRequest,
  sentRequests,
  signedIn,
  stubBackend,
} from "../../helpers/game-action";

stubBackend();

const results: InvitationSendResultFragment[] = [
  { userId: "10", invitation: { id: "i1" }, error: null },
  {
    userId: "11",
    invitation: null,
    error: { __typename: "AlreadyInvitedError", message: "Already invited" },
  },
];

describeMutation("sendGameInvitations", {
  call: () => sendGameInvitations("7", ["10", "11"]),
  document: SendGameInvitationsDocument,
  answer: {
    sendGameInvitations: { __typename: "SendGameInvitationsResponse", results },
  },
  input: { gameId: "7", userIds: ["10", "11"] },
  result: { success: true, results },
  failure: "Failed to send invitations",
});

describeMutation("acceptGameInvitation", {
  call: () => acceptGameInvitation("i1"),
  document: AcceptGameInvitationDocument,
  answer: {
    acceptGameInvitation: {
      __typename: "AcceptGameInvitationResponse",
      invitation: { id: "i1" },
    },
  },
  input: { invitationId: "i1" },
  result: { success: true },
  failure: "Failed to accept invitation",
});

describeMutation("declineGameInvitation", {
  call: () => declineGameInvitation("i1"),
  document: DeclineGameInvitationDocument,
  answer: {
    declineGameInvitation: {
      __typename: "DeclineGameInvitationResponse",
      id: "i1",
    },
  },
  input: { invitationId: "i1" },
  result: { success: true },
  failure: "Failed to decline invitation",
});

describeMutation("cancelGameInvitation", {
  call: () => cancelGameInvitation("i1"),
  document: CancelGameInvitationDocument,
  answer: {
    cancelGameInvitation: {
      __typename: "CancelGameInvitationResponse",
      invitation: { id: "i1" },
    },
  },
  input: { invitationId: "i1" },
  result: { success: true },
  failure: "Failed to cancel invitation",
});

describe("loadGameInvitations", () => {
  const invitations = {
    edges: [
      {
        cursor: "c1",
        node: {
          id: "i1",
          status: GameInvitationStatus.PENDING,
          invitee: {
            __typename: "User",
            id: "10",
            displayName: "Bob J",
            username: "bob",
          },
        },
      },
    ],
    pageInfo: { hasNextPage: false, endCursor: "c1" },
  };
  const data = { game: { invitations } };

  it("asks for the first 50 invitations of any status", async () => {
    answerWith({ data });

    expect(await loadGameInvitations("7")).toEqual(invitations);

    const [{ headers, query, variables }] = sentRequests();
    expect(headers).toMatchObject(signedIn);
    expect(query).toBe(GameInvitationsDocument);
    expect(variables).toEqual({ gameId: "7", first: 50 });
  });

  it("sends the status and the cursor as variables", async () => {
    answerWith({ data });

    await loadGameInvitations("7", GameInvitationStatus.PENDING, 10, "c0");

    expect(sentRequests()[0].variables).toEqual({
      gameId: "7",
      status: "PENDING",
      first: 10,
      after: "c0",
    });
  });

  it("returns the invitations when errors came with them", async () => {
    answerWith({ data, errors: [{ message: "part of it failed" }] });

    expect(await loadGameInvitations("7")).toEqual(invitations);
  });

  it.each([{ data: { game: null } }, { data: null }])(
    "returns null for %j",
    async (answer) => {
      answerWith({ ...answer, errors: [{ message: "failed" }] });

      expect(await loadGameInvitations("7")).toBeNull();
    },
  );

  it("returns null when the request fails", async () => {
    failRequest();

    expect(await loadGameInvitations("7")).toBeNull();
  });
});

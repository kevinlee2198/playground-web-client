import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/graphql/access-token", () => import("../../helpers/accepted-token"));
vi.mock("@/lib/env", () => ({ env: { API_SERVER_URL: "http://backend" } }));
vi.mock("next/cache", () => ({ refresh: vi.fn(), revalidatePath: vi.fn() }));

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
import type { GameInvitationFragment } from "@/components/game/invite-users-dialog.generated";
import { GameInvitationStatus } from "@/graphql/enums.generated";
import {
  answerWith,
  describeChange,
  failRequest,
  sentRequests,
  signedIn,
  stubBackend,
} from "../../helpers/game-action";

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

describe("loadGameInvitations", () => {
  const invitations = {
    edges: [{ cursor: "c1", node: invitation }],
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

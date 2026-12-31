import { vi } from "vitest";

vi.mock("@/lib/graphql/access-token", () => import("../../helpers/accepted-token"));
vi.mock("@/lib/env", () => ({ env: { API_SERVER_URL: "http://backend" } }));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));

import {
  SendGameInvitationsDocument,
  WithdrawGameInvitationsDocument,
} from "@/features/game-page/game-invitations.generated";
import {
  sendGameInvitations,
  withdrawGameInvitations,
} from "@/features/game-page/invitation-actions";
import { describeChange, stubBackend } from "../../helpers/game-action";

stubBackend();

const asked = { gameId: "7", userIds: ["10", "11"] };
const takenBack = { gameId: "7", athleteIds: ["a1"] };

describeChange("sendGameInvitations", {
  call: (owner) => sendGameInvitations(owner, asked),
  document: SendGameInvitationsDocument,
  answer: {
    sendGameInvitations: { __typename: "SendGameInvitationsResponse", notInvited: ["11"] },
  },
  input: asked,
});

describeChange("withdrawGameInvitations", {
  call: (owner) => withdrawGameInvitations(owner, takenBack),
  document: WithdrawGameInvitationsDocument,
  answer: { withdrawGameInvitations: { __typename: "WithdrawGameInvitationsResponse" } },
  input: takenBack,
});

import { vi } from "vitest";

vi.mock("@/lib/graphql/access-token", () => import("../../helpers/accepted-token"));
vi.mock("@/lib/env", () => ({ env: { API_SERVER_URL: "http://backend" } }));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));

import {
  acceptInvitation,
  addMember,
  changeMemberRole,
  declineInvitation,
  inviteMembers,
  joinByLink,
  leaveCommunity,
  removeMember,
  renameMember,
  revokeInviteLink,
  shareInviteLink,
} from "@/features/membership/actions";
import {
  AcceptInvitationDocument,
  AddMemberDocument,
  ChangeMemberRoleDocument,
  DeclineInvitationDocument,
  InviteMembersDocument,
  JoinByLinkDocument,
  LeaveCommunityDocument,
  RemoveMemberDocument,
  RenameMemberDocument,
  RevokeInviteLinkDocument,
  ShareInviteLinkDocument,
} from "@/features/membership/actions.generated";
import { MADE_UP_TOKEN } from "../../../tests/fixtures/mock-data/games";
import { describeChange, stubBackend } from "../../helpers/game-action";

stubBackend();

const typedName = { in: { groupId: "7" }, name: "Sam", requestId: "request-1" };
describeChange("addMember", {
  call: (owner) => addMember(owner, typedName),
  document: AddMemberDocument,
  answer: { addMember: { __typename: "AddMemberResponse" } },
  variables: typedName,
  checksInput: true,
});

describeChange("renameMember", {
  call: (owner) => renameMember(owner, "81", "Samuel"),
  document: RenameMemberDocument,
  answer: { renameMember: { __typename: "RenameMemberResponse" } },
  variables: { memberId: "81", name: "Samuel" },
  checksInput: true,
});

describeChange("changeMemberRole", {
  call: (owner) => changeMemberRole(owner, "81", "SCOREKEEPER"),
  document: ChangeMemberRoleDocument,
  answer: { changeMemberRole: { __typename: "ChangeMemberRoleResponse" } },
  variables: { memberId: "81", role: "SCOREKEEPER" },
});

describeChange("removeMember", {
  call: (owner) => removeMember(owner, "81"),
  document: RemoveMemberDocument,
  answer: { removeMember: { __typename: "RemoveMemberResponse" } },
  variables: { memberId: "81" },
});

describeChange("inviteMembers", {
  call: (owner) => inviteMembers(owner, { leagueId: "7" }, ["11", "12"]),
  document: InviteMembersDocument,
  answer: { inviteMembers: { __typename: "InviteMembersResponse", notInvited: ["12"] } },
  variables: { in: { leagueId: "7" }, userIds: ["11", "12"] },
  refreshes: false,
  checksInput: true,
});

describeChange("shareInviteLink", {
  call: (owner) => shareInviteLink(owner, { leagueId: "7" }),
  document: ShareInviteLinkDocument,
  answer: {
    shareInviteLink: {
      __typename: "ShareInviteLinkResponse",
      inviteLink: { id: "31" },
      token: MADE_UP_TOKEN,
    },
  },
  variables: { in: { leagueId: "7" } },
  refreshes: false,
});

describeChange("revokeInviteLink", {
  call: (owner) => revokeInviteLink(owner, "31"),
  document: RevokeInviteLinkDocument,
  answer: { revokeInviteLink: { __typename: "RevokeInviteLinkResponse" } },
  variables: { linkId: "31" },
  refreshes: false,
});

describeChange("joinByLink", {
  call: (owner) => joinByLink(owner, MADE_UP_TOKEN, true),
  document: JoinByLinkDocument,
  answer: { joinByLink: { __typename: "JoinByLinkResponse", team: { id: "9" } } },
  variables: { token: MADE_UP_TOKEN, asCaptain: true },
  refreshes: false,
});

describeChange("acceptInvitation", {
  call: (owner) => acceptInvitation(owner, "41"),
  document: AcceptInvitationDocument,
  answer: { acceptInvitation: { __typename: "AcceptInvitationResponse" } },
  variables: { invitationId: "41" },
});

describeChange("declineInvitation", {
  call: (owner) => declineInvitation(owner, "41"),
  document: DeclineInvitationDocument,
  answer: { declineInvitation: { __typename: "DeclineInvitationResponse" } },
  variables: { invitationId: "41" },
  refreshes: false,
});

describeChange("leaveCommunity", {
  call: (owner) => leaveCommunity(owner, { groupId: "7" }),
  document: LeaveCommunityDocument,
  answer: { leaveCommunity: { __typename: "LeaveCommunityResponse" } },
  variables: { in: { groupId: "7" } },
});

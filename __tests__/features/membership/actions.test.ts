import { vi } from "vitest";

vi.mock("@/lib/graphql/access-token", () => import("../../helpers/accepted-token"));
vi.mock("@/lib/env", () => ({ env: { API_SERVER_URL: "http://backend" } }));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));

import {
  addMember,
  changeMemberRole,
  inviteMembers,
  leaveCommunity,
  removeMember,
  renameMember,
} from "@/features/membership/actions";
import {
  AddMemberDocument,
  ChangeMemberRoleDocument,
  InviteMembersDocument,
  LeaveCommunityDocument,
  RemoveMemberDocument,
  RenameMemberDocument,
} from "@/features/membership/actions.generated";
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

describeChange("leaveCommunity", {
  call: (owner) => leaveCommunity(owner, { groupId: "7" }),
  document: LeaveCommunityDocument,
  answer: { leaveCommunity: { __typename: "LeaveCommunityResponse" } },
  variables: { in: { groupId: "7" } },
  refreshes: false,
});

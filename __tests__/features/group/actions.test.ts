import { refresh } from "next/cache";
import { expect, it, vi } from "vitest";

vi.mock("@/lib/graphql/access-token", () => import("../../helpers/accepted-token"));
vi.mock("@/lib/env", () => ({ env: { API_SERVER_URL: "http://backend" } }));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));

import { closeGroup, createGroup, leaveGroup, renameGroup } from "@/features/group/actions";
import {
  CloseGroupDocument,
  CreateGroupDocument,
  LeaveGroupDocument,
  RenameGroupDocument,
} from "@/features/group/actions.generated";
import { answerWith, describeChange, sentRequests, stubBackend } from "../../helpers/game-action";

stubBackend();

const newGroup = { requestId: "request-1", name: "Tuesday hoops", timezone: "America/New_York" };
describeChange("createGroup", {
  call: (owner) => createGroup(owner, newGroup),
  document: CreateGroupDocument,
  answer: { createGroup: { __typename: "CreateGroupResponse", group: { id: "7" } } },
  input: newGroup,
  refreshes: false,
  checksInput: true,
});

describeChange("renameGroup", {
  call: (owner) => renameGroup(owner, "7", "Wednesday hoops"),
  document: RenameGroupDocument,
  answer: { updateGroup: { __typename: "UpdateGroupResponse" } },
  input: { groupId: "7", name: "Wednesday hoops" },
  checksInput: true,
});

describeChange("leaveGroup", {
  call: (owner) => leaveGroup(owner, "7"),
  document: LeaveGroupDocument,
  answer: { leaveCommunity: { __typename: "LeaveCommunityResponse" } },
  input: { groupId: "7" },
  refreshes: false,
});

it("closes the group, and refreshes the page", async () => {
  vi.mocked(refresh).mockClear();
  answerWith({ data: { archiveGroup: { __typename: "ArchiveGroupResponse" } } });

  expect((await closeGroup("subject", "7")).kind).toBe("worked");

  expect(sentRequests()).toEqual([
    expect.objectContaining({ query: CloseGroupDocument, variables: { groupId: "7" } }),
  ]);
  expect(refresh).toHaveBeenCalledOnce();
});

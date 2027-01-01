import type { Page } from "@/hooks/use-next-pages";
import { readFor, type ReadResult } from "@/lib/graphql/read-for";
import type { MemberRowFragment } from "../member-row.generated";
import {
  GroupMembersDocument,
  LeagueMembersDocument,
  type GroupMembersQueryVariables,
  type LeagueMembersQueryVariables,
} from "./members.generated";

export type PeopleOf = { groupId: string } | { leagueId: string; seasonId: string };

export interface ListedMember extends MemberRowFragment {
  teams?: { id: string; name: string }[];
}

export type MembersPage = Page<{ node: ListedMember }>;

export function loadMembers(
  variables: GroupMembersQueryVariables | LeagueMembersQueryVariables,
): Promise<ReadResult<MembersPage>> {
  return "groupId" in variables
    ? readFor("person", GroupMembersDocument, variables, ({ group }) => group?.members)
    : readFor("person", LeagueMembersDocument, variables, ({ league }) => league?.members);
}

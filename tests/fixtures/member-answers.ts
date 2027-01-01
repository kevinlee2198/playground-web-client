import type { NextFixture } from "next/experimental/testmode/playwright";
import type { ListedMember } from "@/features/membership/reads/load-members";
import {
  GroupMembersDocument,
  LeagueMembersDocument,
} from "@/features/membership/reads/members.generated";
import { answer } from "./graphql-mock";
import { mockMembers } from "./mock-data/members";

function named(members: ListedMember[], nameContains: string | null = "") {
  const part = nameContains?.toLowerCase() ?? "";
  return members.filter(({ person }) => !part || person.name?.toLowerCase().includes(part));
}

export function answerGroupMembers(next: NextFixture, members: () => ListedMember[]) {
  next.onFetch(
    answer(GroupMembersDocument, ({ nameContains }) => ({
      data: { group: { members: mockMembers(named(members(), nameContains)) } },
    })),
  );
}

export function answerLeagueMembers(next: NextFixture, members: () => ListedMember[]) {
  next.onFetch(
    answer(LeagueMembersDocument, ({ nameContains }) => {
      const page = mockMembers(named(members(), nameContains));
      const edges = page.edges.map(({ node }) => ({ node: { ...node, teams: node.teams ?? [] } }));
      return { data: { league: { members: { ...page, edges } } } };
    }),
  );
}

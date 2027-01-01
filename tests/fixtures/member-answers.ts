import type { NextFixture } from "next/experimental/testmode/playwright";
import type { ListedMember } from "@/features/membership/reads/load-members";
import {
  GroupMembersDocument,
  LeagueMembersDocument,
  type GroupMembersQueryVariables,
} from "@/features/membership/reads/members.generated";
import { answer } from "./graphql-mock";
import { mockMembers } from "./mock-data/members";

function pageOf(
  members: ListedMember[],
  { nameContains, first, after }: Omit<GroupMembersQueryVariables, "groupId">,
) {
  const part = nameContains?.toLowerCase() ?? "";
  const found = members.filter(({ person }) => !part || person.name?.toLowerCase().includes(part));
  const rest = found.slice(found.findIndex(({ id }) => id === after) + 1);
  const shown = rest.slice(0, first);
  return mockMembers(shown, rest.length > first ? (shown.at(-1)?.id ?? null) : null);
}

export function answerGroupMembers(next: NextFixture, members: () => ListedMember[]) {
  next.onFetch(
    answer(GroupMembersDocument, (variables) => ({
      data: { group: { members: pageOf(members(), variables) } },
    })),
  );
}

export function answerLeagueMembers(next: NextFixture, members: () => ListedMember[]) {
  next.onFetch(
    answer(LeagueMembersDocument, (variables) => {
      const page = pageOf(members(), variables);
      const edges = page.edges.map(({ node }) => ({ node: { ...node, teams: node.teams ?? [] } }));
      return { data: { league: { members: { ...page, edges } } } };
    }),
  );
}

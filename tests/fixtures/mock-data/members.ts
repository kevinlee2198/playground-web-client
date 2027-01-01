import type { ListedMember, MembersPage } from "@/features/membership/reads/load-members";

export function mockMember({
  name = "Ada",
  ...overrides
}: Partial<ListedMember> & { name?: string } = {}): ListedMember {
  const username = name.toLowerCase();
  return {
    id: `member-${username}`,
    role: "MEMBER",
    gameCount: null,
    canUpdate: false,
    canRemove: false,
    canChangeRole: false,
    person: {
      name,
      user: { id: `user-${username}`, username, displayName: name, profilePicture: null },
    },
    ...overrides,
  };
}

export function mockTypedName(name: string, overrides: Partial<ListedMember> = {}): ListedMember {
  return mockMember({ name, gameCount: 0, person: { name, user: null }, ...overrides });
}

export function mockHiddenMember(overrides: Partial<ListedMember> = {}): ListedMember {
  return mockMember({ id: "member-hidden", person: { name: null, user: null }, ...overrides });
}

export function mockMembers(
  members: ListedMember[] = [mockMember()],
  endCursor: string | null = null,
): MembersPage {
  return {
    edges: members.map((node) => ({ node })),
    pageInfo: { hasNextPage: endCursor !== null, endCursor },
  };
}

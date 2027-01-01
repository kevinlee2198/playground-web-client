import type { GroupPeopleQuery } from "@/features/game-page/reads/group-people.generated";
import { readGroupPeople } from "@/features/game-page/reads/read-group-people";
import { readGuests } from "@/features/game-page/reads/read-guests";
import { searchUsers } from "@/features/search/use-search-results";
import { getFullName } from "@/lib/utils";
import type { ChosenPerson } from "./played-game";

export interface FoundPlayer extends ChosenPerson {
  username?: string;
}

type GroupMembers = NonNullable<GroupPeopleQuery["group"]>["members"]["edges"];

export function playersAmong(members: GroupMembers, viewerId: string): FoundPlayer[] {
  return members.flatMap(({ node: { id, person } }) => {
    const { name, user } = person;
    if (name === null || user?.id === viewerId) return [];
    return user
      ? { id: user.id, name, username: user.username, athlete: { userId: user.id } }
      : { id: `member-${id}`, name, athlete: { memberId: id } };
  });
}

export function playerSearch(viewerId: string, groupId: string | undefined) {
  return async (query: string, limit: number, signal: AbortSignal) => {
    const [members, guests, users] = await Promise.all([
      groupId ? readGroupPeople({ groupId, nameContains: query, first: limit }, signal) : null,
      readGuests({ search: query, first: limit }, signal),
      searchUsers(query, limit, signal),
    ]);
    if (members && members.kind !== "loaded") return members;
    if (guests.kind !== "loaded") return guests;
    if (users.kind !== "loaded") return users;

    const ofTheGroup = members ? playersAmong(members.data.edges, viewerId) : [];
    const idsInGroup = new Set(ofTheGroup.map(({ id }) => id));
    const found: FoundPlayer[] = [
      ...ofTheGroup,
      ...guests.data.edges.map(({ node: { id, displayName } }) => ({
        id: `guest-${id}`,
        name: displayName,
        athlete: { guestId: id },
      })),
      ...users.data.edges
        .filter(({ node }) => !idsInGroup.has(node.id))
        .map(({ node }) => ({
          id: node.id,
          name: getFullName(node),
          username: node.username,
          athlete: { userId: node.id },
        })),
    ];
    const hasNextPage = [members, guests, users].some((read) => read?.data.pageInfo.hasNextPage);
    return {
      kind: "loaded" as const,
      data: { edges: found.map((node) => ({ node })), pageInfo: { hasNextPage } },
    };
  };
}

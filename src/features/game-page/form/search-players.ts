import { readGuests } from "@/features/game-page/reads/read-guests";
import { searchUsers } from "@/features/search/use-search-results";
import { getFullName } from "@/lib/utils";
import type { ChosenPerson } from "./played-game";

export interface FoundPlayer extends ChosenPerson {
  username?: string;
}

export async function searchPlayers(query: string, limit: number, signal: AbortSignal) {
  const [guests, users] = await Promise.all([
    readGuests({ search: query }, signal),
    searchUsers(query, limit, signal),
  ]);
  if (guests.kind !== "loaded") return guests;
  if (users.kind !== "loaded") return users;

  const found: FoundPlayer[] = [
    ...guests.data.edges.map(({ node: { id, displayName } }) => ({
      id: `guest-${id}`,
      name: displayName,
      athlete: { guestId: id },
    })),
    ...users.data.edges.map(({ node }) => ({
      id: node.id,
      name: getFullName(node),
      username: node.username,
      athlete: { userId: node.id },
    })),
  ];
  return { kind: "loaded" as const, data: { edges: found.map((node) => ({ node })) } };
}

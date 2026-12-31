import { readFor, type ReadResult } from "@/lib/graphql/read-for";
import {
  GroupsToAddToDocument,
  type GroupsToAddToQuery,
  type GroupToAddToFragment,
} from "./groups-to-add-to.generated";

export async function loadGroupsToAddTo(): Promise<ReadResult<GroupToAddToFragment[]>> {
  const groups: GroupToAddToFragment[] = [];
  let after: string | null = null;
  do {
    const read: ReadResult<GroupsToAddToQuery["myGroups"]> = await readFor(
      "person",
      GroupsToAddToDocument,
      { after },
      ({ myGroups }) => myGroups,
    );
    if (read.kind !== "loaded") return read;

    const { edges, pageInfo }: GroupsToAddToQuery["myGroups"] = read.data;
    for (const { node } of edges) {
      const { canAddGame, ...group } = node;
      if (canAddGame) groups.push(group);
    }
    after = pageInfo.hasNextPage ? pageInfo.endCursor : null;
  } while (after);
  return { kind: "loaded", data: groups };
}

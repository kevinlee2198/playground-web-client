import { readAllPages } from "@/lib/graphql/read-all-pages";
import { readFor, type ReadResult } from "@/lib/graphql/read-for";
import { GroupsToAddToDocument, type GroupToAddToFragment } from "./groups-to-add-to.generated";

export async function loadGroupsToAddTo(): Promise<ReadResult<GroupToAddToFragment[]>> {
  const read = await readAllPages((after) =>
    readFor("person", GroupsToAddToDocument, { after }, ({ myGroups }) => myGroups),
  );
  if (read.kind !== "loaded") return read;

  const groups: GroupToAddToFragment[] = [];
  for (const { canAddGame, ...group } of read.data) {
    if (canAddGame) groups.push(group);
  }
  return { kind: "loaded", data: groups };
}

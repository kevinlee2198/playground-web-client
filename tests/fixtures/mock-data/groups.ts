import type { GroupPeopleQuery } from "@/features/game-page/reads/group-people.generated";
import type { GroupToAddToFragment } from "@/features/game-page/reads/groups-to-add-to.generated";

type GroupPeople = NonNullable<GroupPeopleQuery["group"]>["members"];

export function mockGroupPeople(
  people: { id: string; name: string | null; user?: { id: string; username: string } }[],
  endCursor: string | null = null,
): GroupPeople {
  return {
    edges: people.map(({ id, name, user = null }) => ({ node: { id, person: { name, user } } })),
    pageInfo: { hasNextPage: endCursor !== null, endCursor },
  };
}

export const tuesdayHoops: GroupToAddToFragment = {
  id: "group-1",
  name: "Tuesday Hoops",
  timezone: "America/Los_Angeles",
  canUpdate: false,
};

export const sundayTennis: GroupToAddToFragment = {
  id: "group-2",
  name: "Sunday Tennis",
  timezone: "America/New_York",
  canUpdate: true,
};

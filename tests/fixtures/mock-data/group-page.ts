import type { GroupDateFragment } from "@/features/group/group-date.generated";
import type { GroupPageQuery } from "@/features/group/group-page.generated";
import type { MyGroupsQuery } from "@/features/group/reads/my-groups.generated";
import type { GroupDatesQuery } from "@/features/group/reads/group-dates.generated";
import { startInNewYork } from "./games";

type Group = NonNullable<GroupPageQuery["group"]>;
type GroupRow = MyGroupsQuery["myGroups"]["edges"][number]["node"];

export function mockGroup(overrides: Partial<Group> = {}): Group {
  return {
    id: "group-1",
    name: "Tuesday Hoops",
    sportType: "BASKETBALL",
    status: "ACTIVE",
    timezone: "America/New_York",
    viewerMember: { id: "member-ada" },
    canUpdate: false,
    canAddGame: true,
    canLeave: true,
    canInvite: false,
    canAddMember: false,
    ...overrides,
  };
}

export function mockGroupDate({
  startDate = "2031-03-05T00:00:00Z",
  ...overrides
}: Partial<GroupDateFragment> = {}): GroupDateFragment {
  return {
    id: "date-1",
    revision: 1,
    shareToken: null,
    gameStatus: "SCHEDULED",
    ...startInNewYork(startDate),
    startDay: null,
    startedAt: null,
    sportType: "BASKETBALL",
    kind: null,
    places: 10,
    group: { id: "group-1" },
    viewerAthlete: null,
    answers: { count: { in: 8, notAnswered: 5 }, waitingCount: 0 },
    place: null,
    court: null,
    cancelNote: null,
    ...overrides,
  };
}

export function mockGroupDates(
  dates: GroupDateFragment[] = [mockGroupDate()],
  endCursor: string | null = null,
): NonNullable<GroupDatesQuery["group"]>["games"] {
  return {
    edges: dates.map((node) => ({ node })),
    pageInfo: { hasNextPage: endCursor !== null, endCursor },
  };
}

export function mockMyGroups(
  groups: Partial<GroupRow>[] = [{}],
  endCursor: string | null = null,
): MyGroupsQuery["myGroups"] {
  return {
    edges: groups.map((group) => ({
      node: {
        id: "group-1",
        name: "Tuesday Hoops",
        sportType: "BASKETBALL",
        status: "ACTIVE",
        ...group,
      },
    })),
    pageInfo: { hasNextPage: endCursor !== null, endCursor },
  };
}

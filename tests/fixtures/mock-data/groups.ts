import type { GroupToAddToFragment } from "@/features/game-page/reads/groups-to-add-to.generated";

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

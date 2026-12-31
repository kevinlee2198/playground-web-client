import { beforeEach, expect, it, vi } from "vitest";

const { readFor } = vi.hoisted(() => ({ readFor: vi.fn() }));

vi.mock("@/lib/graphql/read-for", () => ({ readFor }));

import { loadGroupsToAddTo } from "@/features/game-page/reads/load-groups-to-add-to";
import { sundayTennis, tuesdayHoops } from "../../../../tests/fixtures/mock-data/groups";

function page(groups: object[], endCursor: string | null) {
  return {
    kind: "loaded",
    data: {
      edges: groups.map((node) => ({ node })),
      pageInfo: { hasNextPage: endCursor !== null, endCursor },
    },
  };
}

beforeEach(() => {
  readFor.mockReset();
});

it("gives the groups of every page in which the person may add a game", async () => {
  readFor
    .mockResolvedValueOnce(
      page(
        [
          { ...tuesdayHoops, canAddGame: true },
          { id: "group-3", name: "Archived", canUpdate: false, canAddGame: false },
        ],
        "cursor-100",
      ),
    )
    .mockResolvedValueOnce(page([{ ...sundayTennis, canAddGame: true }], null));

  expect(await loadGroupsToAddTo()).toEqual({
    kind: "loaded",
    data: [tuesdayHoops, sundayTennis],
  });
  expect(readFor.mock.calls.map(([, , variables]) => variables)).toEqual([
    { after: null },
    { after: "cursor-100" },
  ]);
});

it("gives no half list when a later page could not be read", async () => {
  readFor
    .mockResolvedValueOnce(page([{ ...tuesdayHoops, canAddGame: true }], "cursor-100"))
    .mockResolvedValueOnce({ kind: "failed" });

  expect(await loadGroupsToAddTo()).toEqual({ kind: "failed" });
});

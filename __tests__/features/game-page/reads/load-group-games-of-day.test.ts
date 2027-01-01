import { beforeEach, expect, it, vi } from "vitest";
import { GameStatus } from "@/graphql/enums.generated";

const { readFor } = vi.hoisted(() => ({ readFor: vi.fn() }));

vi.mock("@/lib/graphql/read-for", () => ({ readFor }));

import { loadGroupGamesOfDay } from "@/features/game-page/reads/load-group-games-of-day";

beforeEach(() => {
  readFor.mockReset().mockResolvedValue({ kind: "loaded", data: { edges: [] } });
});

it.each([
  ["a day in Tokyo", "Asia/Tokyo", "2026-12-29", "2026-12-28T15:00:00Z", "2026-12-29T14:59:59.999Z"],
  [
    "the long day on which the clocks go back",
    "America/Los_Angeles",
    "2026-11-01",
    "2026-11-01T07:00:00Z",
    "2026-11-02T07:59:59.999Z",
  ],
  [
    "a day that begins at one o'clock",
    "Africa/Cairo",
    "2026-04-24",
    "2026-04-23T22:00:00Z",
    "2026-04-24T20:59:59.999Z",
  ],
])("asks for the games of %s, in the group's own time", async (_what, timezone, day, from, to) => {
  await loadGroupGamesOfDay({ groupId: "group-1", day, timezone });

  const { groupId, filter } = readFor.mock.lastCall![2];
  expect(groupId).toBe("group-1");
  expect(filter).toMatchObject({ startAfter: from, startBefore: to });
});

it("leaves out only the cancelled ones", async () => {
  await loadGroupGamesOfDay({ groupId: "group-1", day: "2026-12-29", timezone: "Asia/Tokyo" });

  const { statuses } = readFor.mock.lastCall![2].filter;
  expect(new Set([...statuses, GameStatus.CANCELLED])).toEqual(new Set(Object.values(GameStatus)));
  expect(statuses).not.toContain(GameStatus.CANCELLED);
});

import { screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { renderWithMessages } from "../../helpers/render-with-messages";

const { readFor } = vi.hoisted(() => ({ readFor: vi.fn() }));

vi.mock("@/lib/graphql/read-for", () => ({ readFor }));
vi.mock("next-intl/server", () => import("../../helpers/server-translations"));
vi.mock("@/i18n/navigation", () => ({
  Link: (props: React.ComponentProps<"a">) => <a {...props} />,
}));

import { ScheduleLink } from "@/features/league/schedule/schedule-link";

async function show(divisionId?: string) {
  const shown = await ScheduleLink({ leagueId: "7", seasonId: "71", divisionId });
  renderWithMessages(<>{shown}</>);
  return screen.queryByRole("link", { name: "Make the schedule" })?.getAttribute("href") ?? null;
}

function answerWith(season: boolean, north: boolean, south: boolean) {
  const divisions = [
    { id: "n", canPublishSchedule: north },
    { id: "s", canPublishSchedule: south },
  ];
  readFor.mockResolvedValue({ kind: "loaded", data: { canPublishSchedule: season, divisions } });
}

beforeEach(() => vi.resetAllMocks());

it.each([
  ["the season says yes", [true, false, false], undefined, "/league/7/schedule?season=71"],
  ["one of its divisions says yes", [false, false, true], undefined, "/league/7/schedule?season=71"],
  ["the chosen division says yes", [false, true, false], "n", "/league/7/schedule?season=71&division=n"],
  ["only another division says yes", [true, false, true], "n", null],
  ["nobody says yes", [false, false, false], undefined, null],
] as const)("when %s", async (_when, [season, north, south], divisionId, href) => {
  answerWith(season, north, south);

  expect(await show(divisionId)).toBe(href);
});

it("is left out when it cannot be read", async () => {
  readFor.mockResolvedValue({ kind: "failed" });

  expect(await show()).toBeNull();
});

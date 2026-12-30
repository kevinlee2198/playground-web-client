import { screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { readMyLeagues as ReadMyLeagues } from "@/features/league/reads/read-my-leagues";
import { mockLeagueRow, mockMyLeagues } from "../../../tests/fixtures/mock-data/league";
import { stubIntersectionObserver } from "../../helpers/intersection-observer";
import { renderWithMessages } from "../../helpers/render-with-messages";

const { readMyLeagues } = vi.hoisted(() => ({ readMyLeagues: vi.fn<typeof ReadMyLeagues>() }));

vi.mock("@/features/league/reads/read-my-leagues", () => ({ readMyLeagues }));
vi.mock("@/i18n/navigation", () => ({
  Link: (props: React.ComponentProps<"a">) => <a {...props} />,
}));

import { MyLeagues } from "@/features/league/my-leagues";

let triggers: ReturnType<typeof stubIntersectionObserver>;

beforeEach(() => {
  triggers = stubIntersectionObserver();
});

afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

it("leads to each league, with its sport and the season that is running", () => {
  renderWithMessages(
    <MyLeagues
      firstPage={mockMyLeagues([
        mockLeagueRow(),
        mockLeagueRow({ id: "8", name: "Old League", currentSeason: null }),
      ])}
    />,
  );

  const [running, over] = screen.getAllByRole("link");
  expect(running).toHaveAttribute("href", "/league/7");
  expect(running).toHaveAccessibleName("Autumn League Soccer · Autumn 2026");
  expect(over).toHaveAccessibleName("Old League Soccer");
});

it("adds the next leagues when the end of the list comes into view", async () => {
  readMyLeagues.mockResolvedValue({
    kind: "loaded",
    data: mockMyLeagues([mockLeagueRow({ id: "8", name: "Spring League" })]),
  });
  renderWithMessages(<MyLeagues firstPage={mockMyLeagues([mockLeagueRow()], "cursor-20")} />);

  await triggers.intersect();

  await waitFor(() => expect(screen.getAllByRole("link")).toHaveLength(2));
  expect(readMyLeagues).toHaveBeenCalledExactlyOnceWith({ after: "cursor-20" });
});

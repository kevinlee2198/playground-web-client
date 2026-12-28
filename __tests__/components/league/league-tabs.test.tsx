import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

const push = vi.hoisted(() => vi.fn());

vi.mock("@/i18n/navigation", () => ({
  usePathname: () => "/league/7",
  useRouter: () => ({ push }),
}));
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams("season=72") }));

import { LeagueTabs } from "@/components/league/league-tabs";
import { SeasonSelect } from "@/components/league/season-select";
import { LatestParamsProvider } from "@/hooks/use-latest-params";
import { renderWithMessages } from "../../helpers/render-with-messages";

const pushState = vi.spyOn(window.history, "pushState");

beforeEach(() => {
  vi.clearAllMocks();
  renderWithMessages(
    <LatestParamsProvider>
      <SeasonSelect
        seasons={[
          { id: "72", name: "Spring 2027" },
          { id: "71", name: "Autumn 2026" },
        ]}
        seasonId="72"
      />
      <LeagueTabs games="the games" table="the table" teams="the teams" />
    </LatestParamsProvider>,
  );
});

async function chooseSeason(name: string) {
  fireEvent.click(screen.getByRole("combobox", { name: "Season" }));
  const season = await screen.findByRole("option", { name });
  fireEvent.pointerDown(season, { pointerType: "mouse" });
  fireEvent.click(season);
}

const chooseAutumn = () => chooseSeason("Autumn 2026");

it("reads nothing when the season that is shown is chosen", async () => {
  await chooseSeason("Spring 2027");

  await waitFor(() => expect(screen.queryByRole("option")).not.toBeInTheDocument());
  expect(push).not.toHaveBeenCalled();
});

it("opens a tab without reading the page again", () => {
  fireEvent.click(screen.getByRole("tab", { name: "Table" }));

  expect(pushState).toHaveBeenCalledExactlyOnceWith(null, "", "?season=72&tab=table");
  expect(push).not.toHaveBeenCalled();
});

it("opens the chosen season on the tab pressed while it is loading", async () => {
  const seasonArrives = Promise.withResolvers<void>();
  push.mockReturnValue(seasonArrives.promise);

  await chooseAutumn();
  fireEvent.click(screen.getByRole("tab", { name: "Table" }));

  expect(screen.getByRole("combobox", { name: "Season" })).toHaveTextContent("Autumn 2026");
  expect(screen.getByRole("tab", { name: "Table" })).toHaveAttribute("aria-selected", "true");
  expect(push).toHaveBeenLastCalledWith("/league/7?season=71&tab=table", { scroll: false });
  expect(pushState).not.toHaveBeenCalled();
  await act(async () => seasonArrives.resolve());
});

it("says that the chosen season is loading, and marks the old one's games, until it has arrived", async () => {
  const seasonArrives = Promise.withResolvers<void>();
  push.mockReturnValue(seasonArrives.promise);
  const content = screen.getByText("the games").closest("[aria-busy]");
  expect(content).toHaveAttribute("aria-busy", "false");

  await chooseAutumn();
  await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Loading…"));
  expect(content).toHaveAttribute("aria-busy", "true");

  await act(async () => seasonArrives.resolve());
  expect(screen.getByRole("status")).toBeEmptyDOMElement();
  expect(content).toHaveAttribute("aria-busy", "false");
});

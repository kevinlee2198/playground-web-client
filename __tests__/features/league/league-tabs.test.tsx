import { act, cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

const { push, address } = vi.hoisted(() => ({ push: vi.fn(), address: { search: "" } }));

vi.mock("@/i18n/navigation", () => ({
  usePathname: () => "/league/7",
  useRouter: () => ({ push }),
}));
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(address.search) }));

import { ChoiceLoading } from "@/components/playground/choice-loading";
import { PageTabs } from "@/components/playground/page-tabs";
import { DivisionSelect } from "@/features/league/division-select";
import { SeasonSelect } from "@/features/league/season-select";
import { LatestParamsProvider } from "@/hooks/use-latest-params";
import { renderWithMessages } from "../../helpers/render-with-messages";

const pushState = vi.spyOn(window.history, "pushState");

const DIVISIONS = [
  { id: "1", name: "Division 1" },
  { id: "2", name: "Division 2" },
];
const divisionSelect = <DivisionSelect divisions={DIVISIONS} />;

function renderLeague(search = "") {
  address.search = search;
  renderWithMessages(
    <LatestParamsProvider>
      <SeasonSelect
        seasons={[
          { id: "72", name: "Spring 2027" },
          { id: "71", name: "Autumn 2026" },
        ]}
        seasonId="72"
      />
      <ChoiceLoading />
      <PageTabs
        tabs={[
          { value: "games", label: "Games", above: divisionSelect, content: "the games" },
          { value: "table", label: "Table", above: divisionSelect, content: "the table" },
          { value: "people", label: "People", content: "the people" },
        ]}
      />
    </LatestParamsProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
});

async function choose(what: string, name: string) {
  fireEvent.click(screen.getByRole("combobox", { name: what }));
  const option = await screen.findByRole("option", { name });
  fireEvent.pointerDown(option, { pointerType: "mouse" });
  fireEvent.click(option);
}

const chooseSeason = (name: string) => choose("Season", name);
const chooseAutumn = () => chooseSeason("Autumn 2026");

it("reads nothing when the season that is shown is chosen", async () => {
  renderLeague();
  await chooseSeason("Spring 2027");

  await waitFor(() => expect(screen.queryByRole("option")).not.toBeInTheDocument());
  expect(push).not.toHaveBeenCalled();
});

it("opens a tab without reading the page again", () => {
  renderLeague();
  fireEvent.click(screen.getByRole("tab", { name: "Table" }));

  expect(pushState).toHaveBeenCalledExactlyOnceWith(null, "", "?tab=table");
  expect(push).not.toHaveBeenCalled();
});

it("shows the first tab when the address names one that this person does not have", () => {
  renderLeague("tab=teams");

  expect(screen.getByRole("tab", { name: "Games" })).toHaveAttribute("aria-selected", "true");
});

it("opens the chosen season on the tab pressed while it is loading", async () => {
  renderLeague();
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
  renderLeague();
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

it("puts the chosen division into the address, and takes it out again with All", async () => {
  renderLeague("tab=table");
  const division = () => screen.getByRole("combobox", { name: "Division" });
  expect(division()).toHaveTextContent("All");
  await choose("Division", "Division 2");
  expect(push).toHaveBeenLastCalledWith("/league/7?tab=table&division=2", { scroll: false });

  cleanup();
  renderLeague("tab=table&division=2");
  expect(division()).toHaveTextContent("Division 2");
  await choose("Division", "All");
  expect(push).toHaveBeenLastCalledWith("/league/7?tab=table", { scroll: false });
});

it("stands on All when the address names a division that is not there", () => {
  renderLeague("division=99");

  expect(screen.getByRole("combobox", { name: "Division" })).toHaveTextContent("All");
});

it("offers no division where the people stand", () => {
  renderLeague("tab=people");

  expect(screen.queryByRole("combobox", { name: "Division" })).not.toBeInTheDocument();
});

it("lets the chosen season begin with its own coming or earlier games, in all its divisions", async () => {
  renderLeague("tab=games&when=coming&division=2");

  await chooseAutumn();

  expect(push).toHaveBeenCalledExactlyOnceWith("/league/7?tab=games&season=71", { scroll: false });
});

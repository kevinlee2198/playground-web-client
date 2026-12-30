import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { loadSeasonGames as LoadSeasonGames } from "@/features/league/reads/load-season-games";
import { GameStatus } from "@/graphql/enums.generated";
import { askedList } from "../../../tests/fixtures/league-answers";
import { mockSeasonGame, mockSeasonGames } from "../../../tests/fixtures/mock-data/league";
import { stubIntersectionObserver } from "../../helpers/intersection-observer";
import { renderWithMessages } from "../../helpers/render-with-messages";

const { loadSeasonGames, address, push } = vi.hoisted(() => ({
  loadSeasonGames: vi.fn<typeof LoadSeasonGames>(),
  address: { search: "" },
  push: vi.fn(),
}));

vi.mock("@/features/league/reads/load-season-games", () => ({ loadSeasonGames }));
vi.mock("@/features/league/reads/read-season-games", () => ({ readSeasonGames: vi.fn() }));
vi.mock("next-intl/server", () => import("../../helpers/server-translations"));
vi.mock("@/i18n/navigation", () => ({
  Link: (props: React.ComponentProps<"a">) => <a {...props} />,
  usePathname: () => "/league/7",
  useRouter: () => ({ push }),
}));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(address.search),
}));

import { GamesPart } from "@/features/league/games-part";
import { LatestParamsProvider } from "@/hooks/use-latest-params";

const pushState = vi.spyOn(window.history, "pushState");

const NONE = { kind: "loaded", data: mockSeasonGames([]) } as const;
type Read = Awaited<ReturnType<typeof LoadSeasonGames>>;

function gamesOf(...games: Parameters<typeof mockSeasonGame>[0][]): Read {
  return { kind: "loaded", data: mockSeasonGames(games.map(mockSeasonGame)) };
}

function answerLists({ coming = NONE, underWay = NONE, earlier = NONE }: Record<string, Read>) {
  const lists = { coming, underWay, earlier };
  loadSeasonGames.mockImplementation(async (variables) => lists[askedList(variables)]);
}

async function showGames() {
  renderWithMessages(
    <LatestParamsProvider>
      {await GamesPart({
        leagueId: "7",
        seasonId: "71",
        timezone: "America/New_York",
        headingId: "league-name",
      })}
    </LatestParamsProvider>,
  );
}

const shownLinks = () =>
  within(screen.getByRole("tabpanel")).getAllByRole("link").map((link) => link.getAttribute("href"));

beforeEach(() => {
  vi.clearAllMocks();
  address.search = "";
  stubIntersectionObserver();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

it("begins with the coming games, those still being played since yesterday at the top", async () => {
  answerLists({
    coming: gamesOf({ id: "tonight" }),
    underWay: gamesOf({
      id: "since yesterday",
      startDate: "2027-01-05T04:30:00Z",
      gameStatus: GameStatus.IN_PROGRESS,
    }),
    earlier: gamesOf({ id: "last week", startDate: "2026-12-29T00:00:00Z" }),
  });
  await showGames();

  expect(screen.getByRole("tab", { name: "Coming" })).toHaveAttribute("aria-selected", "true");
  expect(shownLinks()).toEqual(["/game/since yesterday", "/game/tonight"]);
});

it("opens the earlier games without reading the page again", async () => {
  answerLists({ coming: gamesOf({ id: "tonight" }), earlier: gamesOf({ id: "last week" }) });
  await showGames();

  fireEvent.click(screen.getByRole("tab", { name: "Earlier games" }));

  expect(pushState).toHaveBeenCalledExactlyOnceWith(null, "", "?when=earlier");
  expect(push).not.toHaveBeenCalled();
});

it("begins with the earlier games when none is coming, as after a season's end", async () => {
  answerLists({ earlier: gamesOf({ id: "the last" }) });
  await showGames();

  expect(shownLinks()).toEqual(["/game/the last"]);
});

it.each([
  ["coming", { earlier: gamesOf({}) }, "No games coming up"],
  ["earlier", { coming: gamesOf({}) }, "No earlier games"],
])("says so when the address asks for %s games and there are none", async (when, lists, text) => {
  address.search = `when=${when}`;
  answerLists(lists);
  await showGames();

  expect(screen.getByRole("tabpanel")).toHaveTextContent(text);
});

it("says that the schedule is not out when there is no game at all", async () => {
  answerLists({});
  await showGames();

  expect(screen.getByText("The schedule is not out yet")).toBeInTheDocument();
  expect(screen.queryByRole("tab")).not.toBeInTheDocument();
});

it.each([
  ["coming", "coming", "earlier"],
  ["underWay", "coming", "earlier"],
  ["earlier", "earlier", "coming"],
])("shows the other games when the %s ones cannot be read", async (list, broken, whole) => {
  const lists = { coming: gamesOf({ id: "a" }), underWay: NONE, earlier: gamesOf({ id: "b" }) };
  answerLists({ ...lists, [list]: { kind: "failed" } });
  address.search = `when=${broken}`;
  await showGames();
  expect(within(screen.getByRole("tabpanel")).getByRole("alert")).toBeInTheDocument();

  cleanup();
  address.search = `when=${whole}`;
  await showGames();
  expect(shownLinks()).toHaveLength(1);
});

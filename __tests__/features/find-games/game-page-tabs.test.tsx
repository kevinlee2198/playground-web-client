import { fireEvent, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

const { push, address } = vi.hoisted(() => ({
  push: vi.fn(),
  address: { search: new URLSearchParams() },
}));

vi.mock("@/i18n/navigation", () => ({
  usePathname: () => "/games",
  useRouter: () => ({ push }),
}));
vi.mock("next/navigation", () => ({ useSearchParams: () => address.search }));

import { GamePageTabs } from "@/features/find-games/game-page-tabs";
import { LatestParamsProvider } from "@/hooks/use-latest-params";
import { renderWithMessages } from "../../helpers/render-with-messages";

beforeEach(() => {
  push.mockReset();
});

it.each([
  {
    tab: "Browse",
    shown: "tab=discover&sportType=TENNIS&radius=10",
    opened: "/games?tab=my&sportType=TENNIS",
  },
  {
    tab: "Discover",
    shown: "sportType=TENNIS&myGames=true&myGamesFilter=managing",
    opened: "/games?sportType=TENNIS&tab=discover",
  },
  {
    tab: "Groups & leagues",
    shown: "tab=discover&sportType=TENNIS&radius=10&myGames=true",
    opened: "/games?tab=groups&sportType=TENNIS",
  },
  {
    tab: "Browse",
    shown: "tab=groups",
    opened: "/games?tab=my",
  },
])("opens $tab at the reader's place, without what only the other tab has", ({ tab, shown, opened }) => {
  address.search = new URLSearchParams(shown);
  renderWithMessages(
    <LatestParamsProvider>
      <GamePageTabs />
    </LatestParamsProvider>,
  );

  fireEvent.click(screen.getByRole("tab", { name: tab }));

  expect(push).toHaveBeenCalledExactlyOnceWith(opened, { scroll: false });
});

it("marks the games for a part that does not exist", () => {
  address.search = new URLSearchParams("tab=teams");
  renderWithMessages(
    <LatestParamsProvider>
      <GamePageTabs />
    </LatestParamsProvider>,
  );

  expect(screen.getByRole("tab", { name: "Browse" })).toHaveAttribute("aria-selected", "true");
});

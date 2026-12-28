import { fireEvent, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

const push = vi.hoisted(() => vi.fn());

vi.mock("@/i18n/navigation", () => ({
  usePathname: () => "/games",
  useRouter: () => ({ push }),
}));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
}));

import { GameListSort } from "@/components/game/game-list-sort";
import { GameSortField, SortDirection } from "@/graphql/enums.generated";
import { renderWithMessages } from "../../helpers/render-with-messages";

afterEach(() => push.mockClear());

it.each([
  {
    choice: "the direction",
    choose: () => fireEvent.click(screen.getByTitle("Newest First")),
    address: "/games?sortDir=ASC",
  },
  {
    choice: "all games",
    choose: () => fireEvent.click(screen.getByRole("tab", { name: "All Games" })),
    address: "/games?",
  },
  {
    choice: "the games I manage",
    choose: () => fireEvent.click(screen.getByRole("button", { name: "Managing" })),
    address: "/games?myGamesFilter=managing",
  },
])("keeps the reader's place when $choice is chosen", ({ choose, address }) => {
  renderWithMessages(
    <GameListSort
      currentSort={{ field: GameSortField.START_DATE, direction: SortDirection.DESC }}
      myGames
    />,
  );

  choose();

  expect(push).toHaveBeenCalledExactlyOnceWith(address, { scroll: false });
});

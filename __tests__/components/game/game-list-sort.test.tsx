import { act, fireEvent, screen } from "@testing-library/react";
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

afterEach(() => {
  vi.useRealTimers();
  push.mockClear();
});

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

it.each([
  { answer: "at once", after: 299, said: "" },
  { answer: "slowly", after: 300, said: "Loading…" },
])("says '$said' while a list that comes $answer is loading", async ({ after, said }) => {
  vi.useFakeTimers();
  const listArrives = Promise.withResolvers<void>();
  push.mockReturnValueOnce(listArrives.promise);
  renderWithMessages(
    <GameListSort
      currentSort={{ field: GameSortField.START_DATE, direction: SortDirection.DESC }}
      myGames
    />,
  );

  await act(async () => fireEvent.click(screen.getByTitle("Newest First")));
  act(() => vi.advanceTimersByTime(after));
  expect(screen.getByRole("status").textContent).toBe(said);

  await act(async () => listArrives.resolve());
  act(() => vi.runAllTimers());
  expect(screen.getByRole("status").textContent).toBe("");
});

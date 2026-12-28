import { fireEvent, screen, waitFor } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";

const push = vi.hoisted(() => vi.fn());

vi.mock("@/i18n/navigation", () => ({
  usePathname: () => "/games",
  useRouter: () => ({ push }),
}));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
}));

import { GameListFilters } from "@/components/game/game-list-filters";
import { renderWithMessages, WithMessages } from "../../helpers/render-with-messages";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  push.mockClear();
});

it("offers every status under one word each, and puts the choice in the address", async () => {
  renderWithMessages(<GameListFilters currentFilters={{}} statusChoice={null} />);

  fireEvent.click(screen.getAllByRole("combobox")[1]);
  const final = await screen.findByRole("option", { name: "Final" });
  expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual([
    "Upcoming",
    "Live",
    "Final",
    "Cancelled",
  ]);

  fireEvent.pointerDown(final, { pointerType: "mouse" });
  fireEvent.click(final);
  expect(push).toHaveBeenCalledWith("/games?gameStatus=COMPLETE", { scroll: false });
});

it("keeps the reader's place when the filters are cleared", () => {
  renderWithMessages(<GameListFilters currentFilters={{}} statusChoice="COMPLETE" />);

  fireEvent.click(screen.getByRole("button", { name: "Clear Filters" }));

  expect(push).toHaveBeenCalledWith("/games?", { scroll: false });
});

it.each([
  { field: "startAfter", button: 0, moment: "2026-07-04T04:00:00.000Z", edge: "start" },
  { field: "startBefore", button: 1, moment: "2026-07-05T03:59:59.999Z", edge: "end" },
])("sends the $edge of the picked day as $field, and shows that day", async ({ field, button, moment }) => {
  vi.stubEnv("TZ", "America/New_York");
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-07-10T16:00:00Z") });
  const { unmount } = renderWithMessages(<GameListFilters currentFilters={{}} statusChoice={null} />);

  fireEvent.click(screen.getAllByRole("button", { name: "Pick a date" })[button]);
  fireEvent.click(await screen.findByRole("button", { name: /July 4th, 2026/ }));

  expect(push).toHaveBeenCalledWith(`/games?${new URLSearchParams({ [field]: moment })}`, {
    scroll: false,
  });
  unmount();

  const filtered = <GameListFilters currentFilters={{ [field]: moment }} statusChoice={null} />;
  expect(renderToString(<WithMessages>{filtered}</WithMessages>)).not.toContain("2026");
  renderWithMessages(filtered);
  vi.setSystemTime(new Date("2026-09-10T16:00:00Z"));
  fireEvent.click(screen.getByRole("button", { name: "July 4, 2026" }));
  const chosenDay = await screen.findByRole("button", { name: /July 4th, 2026, selected/ });
  await waitFor(() => expect(chosenDay).toHaveFocus());
});

it("opens the calendar with the focus on a day, which the arrow keys move", async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-07-10T16:00:00Z") });
  renderWithMessages(<GameListFilters currentFilters={{}} statusChoice={null} />);

  fireEvent.click(screen.getAllByRole("button", { name: "Pick a date" })[0]);
  const today = await screen.findByRole("button", { name: /July 10th, 2026/ });
  await waitFor(() => expect(today).toHaveFocus());
  fireEvent.keyDown(today, { key: "ArrowDown" });

  expect(screen.getByRole("button", { name: /July 17th, 2026/ })).toHaveFocus();
});

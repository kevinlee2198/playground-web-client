import { fireEvent, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";

const push = vi.hoisted(() => vi.fn());

vi.mock("@/i18n/navigation", () => ({
  usePathname: () => "/games",
  useRouter: () => ({ push }),
}));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
}));

import { GameListFilters } from "@/components/game/game-list-filters";
import { renderWithMessages } from "../../helpers/render-with-messages";

it("offers every status under one word each, and puts the choice in the address", async () => {
  renderWithMessages(<GameListFilters currentFilters={{}} statusChoice={null} />);

  fireEvent.click(screen.getAllByRole("combobox")[1]);
  const final = await screen.findByRole("option", { name: "Final" });
  expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual([
    "Upcoming",
    "Live",
    "Final",
    "Cancelled",
    "Forfeited",
  ]);

  fireEvent.pointerDown(final, { pointerType: "mouse" });
  fireEvent.click(final);
  expect(push).toHaveBeenCalledWith("/games?gameStatus=COMPLETE");
});

import { fireEvent, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";

const push = vi.hoisted(() => vi.fn());

vi.mock("@/i18n/navigation", () => ({
  usePathname: () => "/games",
  useRouter: () => ({ push }),
}));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams("tab=discover&sportType=TENNIS&radius=10"),
}));

import { GamePageTabs } from "@/components/game/game-page-tabs";
import { renderWithMessages } from "../../helpers/render-with-messages";

it("keeps the reader's place when another tab is chosen", () => {
  renderWithMessages(<GamePageTabs activeTab="discover" />);

  fireEvent.click(screen.getByRole("tab", { name: "Browse" }));

  expect(push).toHaveBeenCalledExactlyOnceWith("/games?tab=my&sportType=TENNIS", {
    scroll: false,
  });
});

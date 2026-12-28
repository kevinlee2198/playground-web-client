import { fireEvent, screen } from "@testing-library/react";
import type { ComponentProps } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { renderWithMessages } from "../../helpers/render-with-messages";

const { router } = vi.hoisted(() => ({ router: { push: vi.fn() } }));

vi.mock("@/app/api/read/search-users/read-search-users", () => ({ readSearchUsers: vi.fn() }));
vi.mock("@/i18n/navigation", () => ({
  useRouter: () => router,
  getPathname: () => "/en/search",
  Link: ({
    children,
    onClick,
    onNavigate,
    ...props
  }: ComponentProps<"a"> & { onNavigate: () => void }) => (
    <a
      {...props}
      onClick={(event) => {
        event.preventDefault();
        onClick?.(event);
        onNavigate();
      }}
    >
      {children}
    </a>
  ),
}));

import { MobileSearchOverlay } from "@/components/search/mobile-search-overlay";

const onOpenChange = vi.fn();

beforeEach(() => {
  vi.resetAllMocks();
  localStorage.setItem("playground-recent-searches", JSON.stringify(["carol"]));
});

it("closes when the text is searched", () => {
  renderWithMessages(<MobileSearchOverlay open onOpenChange={onOpenChange} />);
  const box = screen.getByRole("combobox", { name: "Search users…" });
  fireEvent.input(box, { target: { value: "bob" }, inputType: "insertText" });

  fireEvent.submit(box);

  expect(router.push).toHaveBeenCalledExactlyOnceWith("/search?q=bob");
  expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false);
});

it("closes when an option is chosen", () => {
  renderWithMessages(<MobileSearchOverlay open onOpenChange={onOpenChange} />);
  const carol = screen.getByRole("option", { name: "carol" });
  expect(carol).toHaveAttribute("href", "/search?q=carol");

  fireEvent.click(carol);

  expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false);
});

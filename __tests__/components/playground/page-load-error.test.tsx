import { fireEvent, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { renderWithMessages } from "../../helpers/render-with-messages";

const { mockRefresh, address } = vi.hoisted(() => ({
  mockRefresh: vi.fn(),
  address: { search: new URLSearchParams() },
}));

vi.mock("@/i18n/navigation", () => ({
  useRouter: () => ({ refresh: mockRefresh }),
}));
vi.mock("next/navigation", () => ({ useSearchParams: () => address.search }));

import { PageLoadError } from "@/components/playground/page-load-error";

it("loads the page again when Try again is pressed", () => {
  renderWithMessages(<PageLoadError headingId="section" />);

  fireEvent.click(screen.getByRole("button", { name: "Try again" }));

  expect(mockRefresh).toHaveBeenCalledTimes(1);
});

it("announces the failure anew when the next address cannot be loaded either, and only then", () => {
  address.search = new URLSearchParams("tab=my");
  const { rerender } = renderWithMessages(<PageLoadError headingId="section" />);
  const alert = screen.getByRole("alert");

  rerender(<PageLoadError headingId="section" />);
  expect(screen.getByRole("alert")).toBe(alert);

  address.search = new URLSearchParams("tab=discover");
  rerender(<PageLoadError headingId="section" />);
  expect(screen.getByRole("alert")).not.toBe(alert);
  expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong");
});

it("keeps the announced failure when only the address changes, on a page that names what the failure changes with", () => {
  address.search = new URLSearchParams("tab=games");
  const { rerender } = renderWithMessages(<PageLoadError headingId="section" changesWith="72" />);
  const alert = screen.getByRole("alert");

  address.search = new URLSearchParams("tab=table");
  rerender(<PageLoadError headingId="section" changesWith="72" />);
  expect(screen.getByRole("alert")).toBe(alert);

  rerender(<PageLoadError headingId="section" changesWith="71" />);
  expect(screen.getByRole("alert")).not.toBe(alert);
});

import { fireEvent, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { renderWithMessages } from "../../helpers/render-with-messages";

const { mockRefresh } = vi.hoisted(() => ({ mockRefresh: vi.fn() }));

vi.mock("@/i18n/navigation", () => ({
  useRouter: () => ({ refresh: mockRefresh }),
}));

import { BlockedUsersError } from "@/app/[locale]/settings/blocked/blocked-users-error";

it("loads the page again when Try again is pressed", () => {
  renderWithMessages(<BlockedUsersError headingId="blocked-users" />);

  fireEvent.click(screen.getByRole("button", { name: "Try again" }));

  expect(mockRefresh).toHaveBeenCalledTimes(1);
});

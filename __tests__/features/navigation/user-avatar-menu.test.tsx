import { act, fireEvent, screen } from "@testing-library/react";
import { createRef } from "react";
import { expect, it, vi } from "vitest";
import type { readDecidesReports as ReadDecidesReports } from "@/features/report/reads/read-decides-reports";
import { renderWithMessages } from "../../helpers/render-with-messages";

const { readDecidesReports } = vi.hoisted(() => ({
  readDecidesReports: vi.fn<typeof ReadDecidesReports>(),
}));

vi.mock("@/features/report/reads/read-decides-reports", () => ({ readDecidesReports }));
vi.mock("@/i18n/navigation", () => ({
  Link: ({
    onNavigate: _onNavigate,
    ...props
  }: React.ComponentProps<"a"> & { onNavigate: () => void }) => <a {...props} />,
}));

import { UserAvatarMenu } from "@/features/navigation/user-avatar-menu";

async function entries(answer: Awaited<ReturnType<typeof ReadDecidesReports>>) {
  readDecidesReports.mockResolvedValue(answer);
  await act(async () => {
    renderWithMessages(
      <UserAvatarMenu
        buttonRef={createRef()}
        onSignOut={vi.fn()}
        onlySignsOut={false}
        user={{ username: "sam" }}
      />,
    );
  });
  fireEvent.click(screen.getByRole("button", { name: "Account menu" }));
  return (await screen.findAllByRole("menuitem")).map(({ textContent }) => textContent);
}

it("leads somebody who decides reports to them", async () => {
  expect(await entries({ kind: "loaded", data: true })).toEqual([
    "View Profile",
    "Settings",
    "Reports",
    "Sign Out",
  ]);
  expect(screen.getByRole("menuitem", { name: "Reports" })).toHaveAttribute("href", "/reports");
});

it.each([
  ["the server says no", { kind: "loaded", data: false }],
  ["the server does not say", { kind: "failed" }],
] as const)("has no entry for reports when %s", async (_when, answer) => {
  expect(await entries(answer)).toEqual(["View Profile", "Settings", "Sign Out"]);
});

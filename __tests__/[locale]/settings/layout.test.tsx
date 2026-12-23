import { screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { renderWithMessages } from "../../helpers/render-with-messages";

const { mockFetchCurrentUser, mockRedirect } = vi.hoisted(() => ({
  mockFetchCurrentUser: vi.fn(),
  mockRedirect: vi.fn(),
}));

vi.mock("@/components/auth/actions", () => ({ fetchCurrentUser: mockFetchCurrentUser }));
vi.mock("@/i18n/navigation", () => ({ redirect: mockRedirect }));
vi.mock("next-intl/server", () => ({ getLocale: async () => "en" }));
vi.mock("@/app/[locale]/settings/settings-sidebar-nav", () => ({
  SettingsSidebarNav: () => null,
}));

import SettingsLayout from "@/app/[locale]/settings/layout";

beforeEach(() => {
  vi.clearAllMocks();
  mockRedirect.mockImplementation(() => {
    throw new Error("redirected");
  });
});

it("shows the settings when the current user could not be loaded", async () => {
  mockFetchCurrentUser.mockResolvedValue({ status: "error" });

  renderWithMessages(await SettingsLayout({ children: "Display settings" }));

  expect(screen.getByText("Display settings")).toBeDefined();
  expect(mockRedirect).not.toHaveBeenCalled();
});

it("sends a person who is not signed in to the home page", async () => {
  mockFetchCurrentUser.mockResolvedValue({ status: "unauthenticated" });

  await expect(SettingsLayout({ children: "Display settings" })).rejects.toThrow("redirected");

  expect(mockRedirect).toHaveBeenCalledWith({ href: "/", locale: "en" });
});

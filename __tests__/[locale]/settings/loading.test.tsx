import { screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { renderWithMessages } from "../../helpers/render-with-messages";
import { NOBODY, SIGNED_IN, UNREADABLE, WITHOUT_TOKEN } from "../../helpers/token-results";

const { readToken } = vi.hoisted(() => ({ readToken: vi.fn() }));

vi.mock("@/lib/graphql/access-token", () => ({ readToken }));
vi.mock("@/lib/auth-client", () => ({ signInWithKeycloak: vi.fn() }));

import SettingsLoading from "@/app/[locale]/settings/loading";

const skeleton = () => screen.queryByRole("status", { name: "Loading settings" });
const signInState = () => screen.queryByRole("heading", { name: "Sign in to see this." });

it("asks a visitor to sign in, without the skeleton", async () => {
  readToken.mockResolvedValue(NOBODY);

  renderWithMessages(await SettingsLoading());

  expect(signInState()).toBeInTheDocument();
  expect(skeleton()).not.toBeInTheDocument();
});

it.each([
  ["a person", SIGNED_IN],
  ["a person without a token just now", WITHOUT_TOKEN],
  ["a session that cannot be read", UNREADABLE],
])("shows the skeleton for %s", async (_who, result) => {
  readToken.mockResolvedValue(result);

  renderWithMessages(await SettingsLoading());

  expect(skeleton()).toBeInTheDocument();
  expect(signInState()).not.toBeInTheDocument();
});

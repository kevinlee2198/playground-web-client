import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GetStartedLink, InlineCta } from "@/features/find-games/inline-cta";

const { signInWithKeycloak } = vi.hoisted(() => ({ signInWithKeycloak: vi.fn() }));
vi.mock("@/lib/auth-client", () => ({ signInWithKeycloak }));
vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));

afterEach(() => {
  signInWithKeycloak.mockClear();
});

describe("home sign-in prompts", () => {
  it.each([
    ["the inline call to action", InlineCta, "inlineButton"],
    ["the get-started link", GetStartedLink, "getStarted"],
  ])("%s signs in with Keycloak", (_, Prompt, label) => {
    render(<Prompt />);

    fireEvent.click(screen.getByRole("button", { name: new RegExp(label) }));

    expect(signInWithKeycloak).toHaveBeenCalledOnce();
  });
});

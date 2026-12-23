import { screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithMessages } from "../../helpers/render-with-messages";
import { RENDER_STOPS } from "../../helpers/render-stops";
import {
  NOBODY,
  SIGNED_IN,
  UNREADABLE,
  VIEWER,
  WITHOUT_TOKEN,
} from "../../helpers/token-results";

const { readToken } = vi.hoisted(() => ({ readToken: vi.fn() }));

vi.mock("@/lib/graphql/access-token", () => ({ readToken }));
vi.mock("@/lib/auth-client", () => ({ signInWithKeycloak: vi.fn() }));
vi.mock("@/i18n/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("next-intl/server", () => import("../../helpers/server-translations"));

import { pageFor } from "@/components/playground/page-for";

const page = vi.fn(async (_viewer: unknown) => <p>the page</p>);

async function open(needs: "person" | "anyone") {
  renderWithMessages(
    <>{await (needs === "person" ? pageFor(needs, page) : pageFor(needs, page))}</>,
  );
}

beforeEach(() => {
  page.mockClear();
});

describe("pageFor", () => {
  it.each([
    ["person", "a token", SIGNED_IN, VIEWER],
    ["person", "no token just now", WITHOUT_TOKEN, VIEWER],
    ["anyone", "a token", SIGNED_IN, VIEWER],
    ["anyone", "no token just now", WITHOUT_TOKEN, VIEWER],
    ["anyone", "no session", NOBODY, null],
  ] as const)("%s, with %s, is the page", async (needs, _what, result, viewer) => {
    readToken.mockResolvedValue(result);

    await open(needs);

    expect(screen.getByText("the page")).toBeInTheDocument();
    expect(page.mock.calls).toStrictEqual([[viewer]]);
  });

  it("person, without a session, asks to sign in and does not run the page", async () => {
    readToken.mockResolvedValue(NOBODY);

    await open("person");

    expect(screen.getByRole("heading", { name: "Sign in to see this." })).toBeInTheDocument();
    expect(page).not.toHaveBeenCalled();
  });

  it.each(["person", "anyone"] as const)(
    "%s, with a session that cannot be read, says so and does not run the page",
    async (needs) => {
      readToken.mockResolvedValue(UNREADABLE);

      await open(needs);

      const section = screen.getByRole("region", { name: "This page couldn't load." });
      expect(section).toContainElement(
        screen.getByRole("heading", { level: 1, name: "This page couldn't load." }),
      );
      expect(section).toContainElement(screen.getByRole("button", { name: "Try again" }));
      expect(screen.queryByText("Sign in to see this.")).not.toBeInTheDocument();
      expect(page).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["its title", <h1 key="title">The page</h1>, () => screen.getByRole("heading", { level: 1 })],
    ["the main content when it has no title", <p key="text">The page</p>, () => screen.getByRole("main")],
  ])(
    "a retry that works moves the focus to %s",
    async (_where, loaded, target) => {
      readToken.mockResolvedValue(UNREADABLE);
      const notLoaded = await pageFor("anyone", page);
      const { rerender } = renderWithMessages(<main id="main-content">{notLoaded}</main>);
      screen.getByRole("button", { name: "Try again" }).focus();

      rerender(<main id="main-content">{loaded}</main>);

      await waitFor(() => expect(target()).toHaveFocus());
    },
  );

  it("a page that loads while the focus is elsewhere leaves it there", async () => {
    readToken.mockResolvedValue(UNREADABLE);
    const notLoaded = await pageFor("anyone", page);
    const withBar = (content: ReactNode) => (
      <>
        <button>The bar</button>
        <main id="main-content">{content}</main>
      </>
    );
    const { rerender } = renderWithMessages(withBar(notLoaded));
    screen.getByRole("button", { name: "The bar" }).focus();

    rerender(withBar(<h1>The page</h1>));

    await Promise.resolve();
    expect(screen.getByRole("button", { name: "The bar" })).toHaveFocus();
  });

  it.each(RENDER_STOPS)("lets %s pass as the same object", async (_what, stop) => {
    readToken.mockResolvedValue(SIGNED_IN);

    const thrown = await pageFor("anyone", () => Promise.reject(stop)).catch(
      (error: unknown) => error,
    );

    expect(thrown).toBe(stop);
  });
});

import { act, screen, waitFor } from "@testing-library/react";
import { isValidElement, type ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { loadAccountState as LoadAccountState } from "@/components/auth/load-account-state";
import { AccountState } from "@/graphql/enums.generated";
import { renderWithMessages } from "../../helpers/render-with-messages";
import { RENDER_STOPS } from "../../helpers/render-stops";
import {
  NOBODY,
  SIGNED_IN,
  UNREADABLE,
  VIEWER,
  WITHOUT_TOKEN,
} from "../../helpers/token-results";

type State = Awaited<ReturnType<typeof LoadAccountState>>;

const { readToken, loadAccountState } = vi.hoisted(() => ({
  readToken: vi.fn(),
  loadAccountState: vi.fn<typeof LoadAccountState>(),
}));

vi.mock("@/lib/graphql/access-token", () => ({ readToken }));
vi.mock("@/components/auth/load-account-state", () => ({ loadAccountState }));
vi.mock("@/components/auth/open-account", () => ({ openAccount: vi.fn() }));
vi.mock("@/lib/auth-client", () => ({
  signInWithKeycloak: vi.fn(),
  useSession: () => ({ data: null, isPending: true }),
}));
vi.mock("@/i18n/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("next-intl/server", () => import("../../helpers/server-translations"));

import { PagePerson, usePageSubject } from "@/components/auth/page-person";
import { pageFor } from "@/components/playground/page-for";

const SubjectOfThePage = () => <output>{usePageSubject() ?? "nobody"}</output>;

const page = vi.fn(async (_viewer: unknown) => <p>the page</p>);

async function open(needs: "person" | "anyone") {
  renderWithMessages(
    <>{await (needs === "person" ? pageFor(needs, page) : pageFor(needs, page))}</>,
  );
}

beforeEach(() => {
  page.mockClear();
  loadAccountState.mockReset();
  loadAccountState.mockResolvedValue({ kind: "loaded", data: AccountState.ACTIVE });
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

  it.each([
    ["the person", SIGNED_IN, VIEWER.subject],
    ["the person without a token just now", WITHOUT_TOKEN, VIEWER.subject],
    ["nobody", NOBODY, "nobody"],
  ])("says that the page belongs to %s", async (_whose, result, subject) => {
    readToken.mockResolvedValue(result);

    const answer = await pageFor("anyone", async () => <SubjectOfThePage />);
    renderWithMessages(<>{answer}</>);

    expect(screen.getByRole("status")).toHaveTextContent(subject);
  });

  it("is keyed by the person, not by the session", async () => {
    const keyOf = async (viewer: Partial<typeof VIEWER>) => {
      readToken.mockResolvedValue({ ...SIGNED_IN, ...viewer });
      const answer = await pageFor("person", page);
      return isValidElement(answer) ? answer.key : null;
    };

    expect(await keyOf({ session: "one" })).toBe(VIEWER.subject);
    expect(await keyOf({ session: "two" })).toBe(VIEWER.subject);
    expect(await keyOf({ subject: "somebody else" })).toBe("somebody else");
  });

  it("wraps the sign-in state too, as nobody's page", async () => {
    readToken.mockResolvedValue(NOBODY);

    expect(await pageFor("person", page)).toMatchObject({
      type: PagePerson,
      key: "nobody",
      props: { subject: null },
    });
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

  describe.each(["person", "anyone"] as const)("%s, with somebody signed in", (needs) => {
    beforeEach(() => {
      readToken.mockResolvedValue(SIGNED_IN);
    });

    it.each([
      [AccountState.NEEDS_BIRTH_DATE, "When were you born?"],
      [AccountState.SIGN_IN_ENDED, "This sign-in is being deleted."],
    ])("shows the page of the state %s and does not run the page", async (state, title) => {
      loadAccountState.mockResolvedValue({ kind: "loaded", data: state });

      await open(needs);
      await act(() => vi.dynamicImportSettled());

      expect(screen.getByRole("heading", { level: 1, name: title })).toBeInTheDocument();
      expect(page).not.toHaveBeenCalled();
    });

    it.each<State>([{ kind: "failed" }, { kind: "notFound" }, { kind: "signIn" }])(
      "says that the page couldn't load when the state could not be read: $kind",
      async (state) => {
        loadAccountState.mockResolvedValue(state);

        await open(needs);

        expect(
          screen.getByRole("heading", { level: 1, name: "This page couldn't load." }),
        ).toBeInTheDocument();
        expect(page).not.toHaveBeenCalled();
      },
    );
  });

  it.each(["person", "anyone"] as const)("%s, does not ask about a visitor's account", async (needs) => {
    readToken.mockResolvedValue(NOBODY);

    await open(needs);

    expect(loadAccountState).not.toHaveBeenCalled();
  });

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

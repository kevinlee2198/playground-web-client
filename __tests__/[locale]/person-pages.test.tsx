import { screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithMessages } from "../helpers/render-with-messages";
import { NOBODY, SIGNED_IN, UNREADABLE, WITHOUT_TOKEN } from "../helpers/token-results";

const { readToken, fetchMock, redirect } = vi.hoisted(() => ({
  readToken: vi.fn(),
  fetchMock: vi.fn(),
  redirect: vi.fn(),
}));

vi.mock("@/lib/env", () => ({ env: { API_SERVER_URL: "http://backend.test" } }));
vi.mock("@/lib/graphql/access-token", () => ({
  readToken,
  currentSession: async () => ({ user: { id: "1" } }),
  SignedOutError: class extends Error {},
}));
vi.mock("@/lib/auth", () => ({}));
vi.mock("@/lib/auth-client", () => ({
  signInWithKeycloak: vi.fn(),
  useSession: () => ({ data: null, isPending: true }),
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ children }: { children: ReactNode }) => children,
  redirect,
  usePathname: () => "/",
  useRouter: () => ({ refresh: vi.fn() }),
}));
vi.mock("next-intl/server", () => import("../helpers/server-translations"));
vi.mock("@/components/chat/chat-layout", () => ({ ChatLayout: () => null }));
vi.mock("@/components/game/create-game-form", () => ({ CreateGameForm: () => null }));

import ChatPage from "@/app/[locale]/chat/page";
import GameDetailPage from "@/app/[locale]/game/[id]/page";
import CreateGamePage from "@/app/[locale]/game/page";
import GamesPage from "@/app/[locale]/games/page";
import HomePage from "@/app/[locale]/page";
import SearchPage from "@/app/[locale]/search/page";
import DisplaySettingsPage from "@/app/[locale]/settings/display/page";
import GamesSettingsPage from "@/app/[locale]/settings/games/page";
import NotificationsSettingsPage from "@/app/[locale]/settings/notifications/page";
import PrivacySettingsPage from "@/app/[locale]/settings/privacy/page";
import UserProfilePage from "@/app/[locale]/user/[username]/page";

const searchParams = Promise.resolve({});
const PAGES: [string, () => Promise<ReactNode>][] = [
  ["games", () => GamesPage({ searchParams })],
  ["game", CreateGamePage],
  ["chat", () => ChatPage({ searchParams })],
  ["settings/display", DisplaySettingsPage],
  ["settings/games", GamesSettingsPage],
  ["settings/notifications", NotificationsSettingsPage],
  ["settings/privacy", PrivacySettingsPage],
];

async function open(page: () => Promise<ReactNode>) {
  renderWithMessages(<>{await page()}</>);
}

const signInState = () => screen.queryByRole("heading", { name: "Sign in to see this." });

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe.each(PAGES)("the page %s", (_name, page) => {
  it("asks nobody in particular to sign in, and reads nothing", async () => {
    readToken.mockResolvedValue(NOBODY);

    await open(page);

    expect(signInState()).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(redirect).not.toHaveBeenCalled();
  });

  it("says it could not load when the session cannot be read, and reads nothing", async () => {
    readToken.mockResolvedValue(UNREADABLE);

    await open(page);

    expect(
      screen.getByRole("heading", { level: 1, name: "This page couldn't load." }),
    ).toBeInTheDocument();
    expect(signInState()).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("a person whose token cannot be fetched just now", () => {
  beforeEach(() => {
    readToken.mockResolvedValue(WITHOUT_TOKEN);
  });

  afterEach(() => {
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each<[string, () => Promise<ReactNode>]>([
    ["games", () => GamesPage({ searchParams })],
    ["chat", () => ChatPage({ searchParams })],
    [
      "user/[username]",
      () => UserProfilePage({ params: Promise.resolve({ locale: "en", username: "bob" }) }),
    ],
    [
      "game/[id]",
      () => GameDetailPage({ params: Promise.resolve({ locale: "en", id: "1" }) }),
    ],
  ])("gets the error page on %s", async (_name, page) => {
    await expect(page()).rejects.toThrow(/failed: unavailable$/);
  });

  it.each<[string, () => Promise<ReactNode>, string]>([
    ["home", () => HomePage({ searchParams }), "Failed to load activity feed"],
    [
      "search",
      () =>
        SearchPage({
          params: Promise.resolve({ locale: "en" }),
          searchParams: Promise.resolve({ q: "bob" }),
        }),
      "Failed to search. Please try again.",
    ],
  ])("gets the message of the %s page", async (_name, page, message) => {
    await open(page);

    expect(screen.getByText(message)).toBeInTheDocument();
    expect(signInState()).not.toBeInTheDocument();
  });
});

const EMPTY = { edges: [], pageInfo: { hasNextPage: false, endCursor: null } };
const BLOCKED = {
  ...EMPTY,
  edges: [{ cursor: "c", node: { id: "2", displayName: "Bob Blocked", username: "bob" } }],
};
const ANSWERS: Record<string, object> = {
  UserPreferences: { data: null, errors: [{ message: "failed" }] },
  BlockedUsers: { data: { blockedUsers: BLOCKED } },
  FollowRequests: { data: { followRequests: EMPTY } },
};

describe("a person whose preferences do not load", () => {
  beforeEach(() => {
    readToken.mockResolvedValue(SIGNED_IN);
    fetchMock.mockImplementation(async (_url: string, { body }: { body: string }) =>
      Response.json(ANSWERS[JSON.parse(body).operationName]),
    );
  });

  it.each([
    ["games", GamesSettingsPage, "Games", "Configure your game experience"],
    ["notifications", NotificationsSettingsPage, "Notifications", "Control how you receive updates"],
    ["privacy", PrivacySettingsPage, "Privacy", "Control who can see your information"],
  ] as const)("stays on the %s settings and can try again", async (name, page, title, description) => {
    await open(page);

    const heading = screen.getByRole("heading", { level: 2, name: title });
    expect(heading).toHaveAttribute("id", `${name}-settings-heading`);
    expect(screen.getByText(description)).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Try again" })).toHaveLength(1);
    expect(signInState()).not.toBeInTheDocument();
    expect(redirect).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByText("Loading…")).not.toBeInTheDocument());
  });

  it("still sees the blocked people and the follow requests on the privacy page", async () => {
    await open(PrivacySettingsPage);

    expect(screen.getByText("Bob Blocked")).toBeInTheDocument();
    expect(await screen.findByText("No pending follow requests")).toBeInTheDocument();
  });
});

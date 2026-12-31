import { screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import type { TokenResult } from "@/lib/graphql/access-token";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithMessages } from "../helpers/render-with-messages";
import { ENDED, NOBODY, SIGNED_IN, UNREADABLE, WITHOUT_TOKEN } from "../helpers/token-results";

const { readToken, fetchMock, redirect } = vi.hoisted(() => ({
  readToken: vi.fn(),
  fetchMock: vi.fn(),
  redirect: vi.fn(),
}));

vi.mock("@/lib/env", () => ({ env: { API_SERVER_URL: "http://backend.test" } }));
vi.mock("@/lib/graphql/access-token", () => ({
  readToken,
  currentSession: async () => ({ user: { id: "1" } }),
  currentCookieHeaders: async () => new Headers(),
}));
vi.mock("@/lib/auth", () => ({ rememberSessionEnd: vi.fn() }));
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
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("next-intl/server", () => import("../helpers/server-translations"));
vi.mock("@/features/chat/chat-layout", () => ({ ChatLayout: () => null }));
vi.mock("@/features/game-page/form/create-game-form", () => ({ CreateGameForm: () => null }));

import ChatPage from "@/app/[locale]/chat/page";
import GameDetailPage from "@/app/[locale]/game/[id]/page";
import CreateGamePage from "@/app/[locale]/game/(plan)/page";
import GamesPage from "@/app/[locale]/games/page";
import LeaguePage from "@/app/[locale]/league/[id]/(public)/page";
import TeamPage from "@/app/[locale]/league/[id]/(public)/team/[teamId]/page";
import HomePage from "@/app/[locale]/page";
import SearchPage from "@/app/[locale]/search/page";
import DisplaySettingsPage from "@/app/[locale]/settings/display/page";
import PrivacySettingsPage from "@/app/[locale]/settings/privacy/page";
import UserProfilePage from "@/app/[locale]/user/[username]/page";
import VenuePage from "@/app/[locale]/venue/[id]/page";

const searchParams = Promise.resolve({});
const PAGES: [string, () => Promise<ReactNode>][] = [
  ["games", () => GamesPage({ searchParams })],
  ["game", () => CreateGamePage({ searchParams })],
  ["chat", ChatPage],
  ["settings/display", DisplaySettingsPage],
  ["settings/privacy", PrivacySettingsPage],
];

const openProfile = () =>
  UserProfilePage({ params: Promise.resolve({ locale: "en", username: "bob" }) });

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
    ["home", () => HomePage({ searchParams })],
    ["games", () => GamesPage({ searchParams })],
    [
      "game/[id]",
      () => GameDetailPage({ params: Promise.resolve({ locale: "en", id: "1" }), searchParams }),
    ],
    [
      "league/[id]",
      () => LeaguePage({ params: Promise.resolve({ locale: "en", id: "1" }), searchParams }),
    ],
    [
      "league/[id]/team/[teamId]",
      () => TeamPage({ params: Promise.resolve({ locale: "en", id: "1", teamId: "2" }) }),
    ],
    ["venue/[id]", () => VenuePage({ params: Promise.resolve({ locale: "en", id: "1" }) })],
    ["chat", ChatPage],
    ["user/[username]", openProfile],
    [
      "search",
      () =>
        SearchPage({
          params: Promise.resolve({ locale: "en" }),
          searchParams: Promise.resolve({ q: "bob" }),
        }),
    ],
  ])("reads that the %s page couldn't load", async (_name, page) => {
    await open(page);

    expect(screen.getByText("This page couldn't load.")).toBeInTheDocument();
    expect(signInState()).not.toBeInTheDocument();
  });
});

const EMPTY = { edges: [], pageInfo: { hasNextPage: false, endCursor: null } };
const BLOCKED = {
  ...EMPTY,
  edges: [{ node: { id: "2", displayName: "Bob Blocked" } }],
};
const FAILED = { data: null, errors: [{ message: "failed" }] };
const ANSWERS: Record<string, object> = {
  MyAccount: { data: { myAccount: { state: "ACTIVE" } } },
  UserPreferences: FAILED,
  BlockedUsers: { data: { blockedUsers: BLOCKED } },
  FollowRequests: { data: { followRequests: EMPTY } },
  ViewerId: { data: { me: { id: "1" } } },
  ChatRooms: { data: { chatRooms: EMPTY } },
};

const operationIn = (body: string): string => JSON.parse(body).operationName;

function answerWith(answers: Record<string, object>) {
  fetchMock.mockImplementation(async (_url: string, { body }: { body: string }) =>
    Response.json(answers[operationIn(body)]),
  );
}

function letTheSessionEndAfterTheAccountIsRead(result: TokenResult) {
  readToken
    .mockResolvedValueOnce(SIGNED_IN)
    .mockResolvedValueOnce(SIGNED_IN)
    .mockResolvedValue(result);
  answerWith(ANSWERS);
}

const sentOperations = () => fetchMock.mock.calls.map(([, { body }]) => operationIn(body));

it("the profile page asks to sign in when the session ends before the person is read", async () => {
  letTheSessionEndAfterTheAccountIsRead(ENDED);

  await open(openProfile);

  expect(signInState()).toBeInTheDocument();
  expect(sentOperations()).toEqual(["MyAccount"]);
});

it("the privacy page reads nothing once the session is gone", async () => {
  letTheSessionEndAfterTheAccountIsRead(NOBODY);

  await open(PrivacySettingsPage);

  expect(sentOperations()).toEqual(["MyAccount"]);
  expect(screen.getAllByRole("button", { name: "Try again" })).toHaveLength(3);
});

it.each(["ViewerId", "ChatRooms"])(
  "the chat page says that it couldn't load when %s fails",
  async (operation) => {
    readToken.mockResolvedValue(SIGNED_IN);
    answerWith({ ...ANSWERS, [operation]: FAILED });

    await open(ChatPage);

    expect(
      screen.getByRole("heading", { level: 1, name: "This page couldn't load." }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  },
);

describe("the follow requests on the privacy page", () => {
  it("are asked for 20 at a time", async () => {
    readToken.mockResolvedValue(SIGNED_IN);
    answerWith(ANSWERS);

    await open(PrivacySettingsPage);

    const queries = fetchMock.mock.calls.map(([, { body }]) => JSON.parse(body).query);
    expect(queries).toContainEqual(
      expect.stringContaining("followRequests(direction:INCOMING first:20 "),
    );
  });

  it("say so when they do not load, and never that there are none", async () => {
    readToken.mockResolvedValue(SIGNED_IN);
    answerWith({ ...ANSWERS, FollowRequests: FAILED });

    await open(PrivacySettingsPage);

    const section = document.getElementById("follow-requests")!;
    expect(within(section).getByRole("alert")).toHaveTextContent("Something went wrong");
    expect(within(section).getByRole("button", { name: "Try again" })).toBeInTheDocument();
    expect(screen.queryByText("No pending follow requests")).not.toBeInTheDocument();
  });
});

describe("a person whose preferences do not load", () => {
  beforeEach(() => {
    readToken.mockResolvedValue(SIGNED_IN);
    answerWith(ANSWERS);
  });

  it("stays on the privacy settings and can try again", async () => {
    await open(PrivacySettingsPage);

    const heading = screen.getByRole("heading", { level: 2, name: "Privacy" });
    expect(heading).toHaveAttribute("id", "privacy-settings-heading");
    expect(screen.getByText("Control who can see your information")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Try again" })).toHaveLength(1);
    expect(signInState()).not.toBeInTheDocument();
    expect(redirect).not.toHaveBeenCalled();
  });

  it("still sees the blocked people and the follow requests on the privacy page", async () => {
    await open(PrivacySettingsPage);

    expect(screen.getByText("Bob Blocked")).toBeInTheDocument();
    expect(screen.getByText("No pending follow requests")).toBeInTheDocument();
  });
});

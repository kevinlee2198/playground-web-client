import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ComponentProps } from "react";

const { authExchange, readToken, notFound, clientProps } = vi.hoisted(() => ({
  authExchange: vi.fn(),
  readToken: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error("not found");
  }),
  clientProps: vi.fn(),
}));

vi.mock("@/lib/graphql/request", () => ({ authExchange }));
vi.mock("@/lib/graphql/access-token", () => ({ readToken }));
vi.mock("@/components/auth/load-account-state", () => import("../../helpers/active-account"));
vi.mock("next/navigation", () => ({ notFound, useSearchParams: () => new URLSearchParams() }));
vi.mock("@/i18n/navigation", () => ({
  useRouter: vi.fn(),
  Link: (props: ComponentProps<"a">) => <a {...props} />,
}));
vi.mock("@/lib/auth-client", () => ({
  signInWithKeycloak: vi.fn(),
  useSession: () => ({ data: null, isPending: true }),
}));
vi.mock("next-intl/server", () => import("../../helpers/server-translations"));
vi.mock("@/features/game-page/game-detail-client", () => ({
  GameDetailClient: (props: Record<string, unknown>) => {
    clientProps(props);
    return <p>the game</p>;
  },
}));
vi.mock("@/features/game-page/back-button", () => ({ BackButton: () => null }));

import {
  GamePageDocument,
  type GamePageQuery,
} from "@/features/game-page/game-page.generated";
import GameDetailPage from "@/app/[locale]/game/[id]/page";
import { ViewerIdDocument } from "@/components/auth/viewer-id.generated";
import type { GameDetailClient } from "@/features/game-page/game-detail-client";
import GameNotFound from "@/app/[locale]/game/[id]/not-found";
import { GameStatus, GameVisibility } from "@/graphql/enums.generated";
import { mockGameStats } from "../../../tests/fixtures/mock-data/game-stats";
import { MADE_UP_TOKEN } from "../../../tests/fixtures/mock-data/games";
import { basketballGameDetail } from "../../helpers/basketball-game-detail";
import { renderWithMessages } from "../../helpers/render-with-messages";
import { NOBODY, SIGNED_IN } from "../../helpers/token-results";

const NOT_AVAILABLE = "This page is not available. It may be private, or the link is wrong.";

type Game = NonNullable<GamePageQuery["game"]>;

const game: Game = {
  ...basketballGameDetail(),
  media: { edges: [], pageInfo: { hasNextPage: true, endCursor: "m1" } },
  changes: null,
  stats: mockGameStats({ BASKETBALL: [] }),
};
const answers = new Map<unknown, unknown>();

function answerOf(data: unknown, ...classifications: string[]) {
  const errors = classifications.map((classification) => ({ extensions: { classification } }));
  return { kind: "answer", data, errors };
}

const openGame = (search: { token?: string | string[] } = {}) =>
  GameDetailPage({
    params: Promise.resolve({ locale: "en", id: "1" }),
    searchParams: Promise.resolve(search),
  });

async function openPage() {
  renderWithMessages(<>{await openGame()}</>);
  return clientProps.mock.lastCall![0] as ComponentProps<typeof GameDetailClient>;
}

const notLoaded = () => screen.queryByRole("heading", { name: "This page couldn't load." });

function sentDocuments(): unknown[] {
  return authExchange.mock.calls.map(([document]) => document);
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  answers.clear();
  answers.set(GamePageDocument, answerOf({ game }));
  answers.set(ViewerIdDocument, answerOf({ me: { id: "7" } }));
  authExchange.mockImplementation(async (document: unknown) => answers.get(document));
  readToken.mockResolvedValue(SIGNED_IN);
});

describe("the game page for someone who is signed in", () => {
  it("reads the statistics with the game, in one request", async () => {
    const props = await openPage();

    expect(sentDocuments()).toEqual([GamePageDocument, ViewerIdDocument]);
    expect(authExchange.mock.calls[0][1]).toEqual({ id: "1" });
    expect(props.currentUserId).toBe("7");
    expect(props.initialMediaPageInfo).toEqual({ hasNextPage: true, endCursor: "m1" });
    expect(props.initialStats).toEqual(game.stats);
    expect(props.game).not.toHaveProperty("media");
    expect(props.game).not.toHaveProperty("stats");
  });

  it.each([
    ["offers", { __typename: "GameChangeConnection" as const }, true],
    ["does not offer", null, false],
  ])("%s the list of changes where the server answers %o for it", async (_what, changes, sees) => {
    answers.set(GamePageDocument, answerOf({ game: { ...game, changes } }));

    expect((await openPage()).seesChanges).toBe(sees);
  });

  it("asks for the viewer without waiting for the game", async () => {
    authExchange.mockReturnValue(new Promise(() => {}));

    void openGame();

    await vi.waitFor(() =>
      expect(sentDocuments()).toEqual([GamePageDocument, ViewerIdDocument]),
    );
  });

  it("stays up when the statistics could not be read", async () => {
    answers.set(GamePageDocument, answerOf({ game: { ...game, stats: null } }, "INTERNAL_ERROR"));

    const props = await openPage();

    expect(screen.getByText("the game")).toBeInTheDocument();
    expect(props.initialStats).toBeNull();
  });

  it.each(Object.values(GameStatus))("reads the stats of a %s game", async (gameStatus) => {
    answers.set(GamePageDocument, answerOf({ game: { ...game, gameStatus } }));

    expect((await openPage()).initialStats).toEqual(game.stats);
  });

  it("shows the game when errors came with it", async () => {
    answers.set(GamePageDocument, answerOf({ game }, "INTERNAL_ERROR"));

    expect((await openPage()).game.id).toBe("1");
  });

  it("says the game was not found when it is null", async () => {
    answers.set(GamePageDocument, answerOf({ game: null }, "NOT_FOUND"));

    await expect(openPage()).rejects.toThrow("not found");

    renderWithMessages(<GameNotFound />);
    expect(screen.getByRole("heading", { name: NOT_AVAILABLE })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Return Home" })).toHaveAttribute("href", "/");
  });

  it.each([
    ["the game", GamePageDocument, answerOf({ game: null }, "INTERNAL_ERROR")],
    ["the viewer", ViewerIdDocument, answerOf(null, "INTERNAL_ERROR")],
  ])("says that it couldn't load when %s could not be read", async (_what, document, answer) => {
    answers.set(document, answer);

    renderWithMessages(<>{await openGame()}</>);

    expect(notLoaded()).toBeInTheDocument();
    expect(clientProps).not.toHaveBeenCalled();
  });
});

describe("the game page for a visitor", () => {
  beforeEach(() => {
    readToken.mockResolvedValue(NOBODY);
  });

  it.each([
    ["the link's token", { token: MADE_UP_TOKEN }, MADE_UP_TOKEN],
    ["no token when the address has two", { token: [MADE_UP_TOKEN, "another"] }, undefined],
  ])("reads the game with %s", async (_what, search, token) => {
    renderWithMessages(<>{await openGame(search)}</>);

    expect(authExchange.mock.calls[0][1]).toEqual({ id: "1", token });
  });

  it("reads the game with its statistics, and no viewer", async () => {
    const props = await openPage();

    expect(sentDocuments()).toEqual([GamePageDocument]);
    expect(props.currentUserId).toBeNull();
    expect(props.initialStats).toEqual(game.stats);
  });

  it.each([
    ["is null", answerOf({ game: null }, "NOT_FOUND")],
    ["is private", answerOf({ game: { ...game, visibility: GameVisibility.PRIVATE } })],
  ])("says one thing and offers to sign in when the game %s", async (_what, answer) => {
    answers.set(GamePageDocument, answer);

    renderWithMessages(<>{await openGame({ token: MADE_UP_TOKEN })}</>);

    expect(screen.getByRole("heading", { name: NOT_AVAILABLE })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sign In" })).toBeInTheDocument();
    expect(sentDocuments()).toEqual([GamePageDocument]);
    expect(notFound).not.toHaveBeenCalled();
  });

  it("says that it couldn't load, and asks for no sign-in, when the game could not be read", async () => {
    answers.set(GamePageDocument, answerOf(null, "INTERNAL_ERROR"));

    renderWithMessages(<>{await openGame()}</>);

    expect(notLoaded()).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: NOT_AVAILABLE })).toBeNull();
    expect(screen.queryByRole("button", { name: "Sign In" })).toBeNull();
  });
});

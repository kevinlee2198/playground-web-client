import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ComponentProps } from "react";

const { authRequest, readToken, notFound, clientProps } = vi.hoisted(() => ({
  authRequest: vi.fn(),
  readToken: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error("not found");
  }),
  clientProps: vi.fn(),
}));

vi.mock("@/lib/graphql/request", () => ({ authRequest }));
vi.mock("@/lib/graphql/access-token", () => ({ readToken }));
vi.mock("next/navigation", () => ({ notFound, unstable_rethrow: vi.fn() }));
vi.mock("@/i18n/navigation", () => ({ useRouter: vi.fn() }));
vi.mock("@/lib/auth-client", () => ({
  signInWithKeycloak: vi.fn(),
  useSession: () => ({ data: null, isPending: true }),
}));
vi.mock("next-intl/server", () => ({
  getTranslations: async () => (key: string) => key,
}));
vi.mock("@/components/game/live/game-detail-client", () => ({
  GameDetailClient: (props: Record<string, unknown>) => {
    clientProps(props);
    return <p>the game</p>;
  },
}));
vi.mock("@/components/game/game-detail-hero", () => ({ GameDetailHero: () => null }));
vi.mock("@/components/game/back-button", () => ({ BackButton: () => null }));

import {
  GamePageDocument,
  GamePageViewerDocument,
  type GamePageQuery,
} from "@/app/[locale]/game/[id]/game-page.generated";
import { GameBasketballStatsDocument } from "@/lib/stats/game-stats.generated";
import GameDetailPage from "@/app/[locale]/game/[id]/page";
import type { GameDetailClient } from "@/components/game/live/game-detail-client";
import { PagePerson } from "@/components/auth/page-person";
import { SignInState } from "@/components/playground/sign-in-state";
import { GameStatus, GameVisibility } from "@/graphql/enums.generated";
import { basketballGameDetail } from "../../helpers/basketball-game-detail";
import { renderWithMessages } from "../../helpers/render-with-messages";
import { NOBODY, SIGNED_IN } from "../../helpers/token-results";

type Game = NonNullable<GamePageQuery["game"]>;

const game: Game = {
  ...basketballGameDetail(),
  media: { edges: [], pageInfo: { hasNextPage: true, endCursor: "m1" } },
};
const answers = new Map<unknown, unknown>();

const openGame = () => GameDetailPage({ params: Promise.resolve({ locale: "en", id: "1" }) });

async function openPage() {
  renderWithMessages(<>{await openGame()}</>);
  return clientProps.mock.lastCall![0] as ComponentProps<typeof GameDetailClient>;
}

function sentDocuments(): unknown[] {
  return authRequest.mock.calls.map(([document]) => document);
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  answers.clear();
  answers.set(GamePageDocument, { data: { game } });
  answers.set(GamePageViewerDocument, { data: { me: { id: "7" } } });
  answers.set(GameBasketballStatsDocument, {
    data: { stats: { edges: [], pageInfo: { hasNextPage: false, endCursor: null } } },
  });
  authRequest.mockImplementation(async (document: unknown) => answers.get(document));
  readToken.mockResolvedValue(SIGNED_IN);
});

describe("the game page for someone who is signed in", () => {
  it("reads the game, the viewer and the stats, and hands them on", async () => {
    const props = await openPage();

    expect(authRequest).toHaveBeenCalledWith(GamePageDocument, { id: "1" });
    expect(authRequest).toHaveBeenCalledWith(GameBasketballStatsDocument, {
      gameId: "1",
      first: 100,
      after: null,
    });
    expect(props.currentUserId).toBe("7");
    expect(props.initialMediaPageInfo).toEqual({ hasNextPage: true, endCursor: "m1" });
    expect(props.initialStats).toEqual({ BASKETBALL: [] });
    expect(props.game).not.toHaveProperty("media");
  });

  it("asks for the viewer without waiting for the game", async () => {
    authRequest.mockReturnValue(new Promise(() => {}));

    void openGame();

    await vi.waitFor(() =>
      expect(sentDocuments()).toEqual([GamePageDocument, GamePageViewerDocument]),
    );
  });

  it("stays up when the stats could not be read", async () => {
    answers.set(GameBasketballStatsDocument, { data: { stats: null }, errors: [{}] });

    const props = await openPage();

    expect(screen.getByText("the game")).toBeInTheDocument();
    expect(props.initialStats).toEqual({ BASKETBALL: null });
  });

  it.each(Object.values(GameStatus))("reads the stats of a %s game", async (gameStatus) => {
    answers.set(GamePageDocument, { data: { game: { ...game, gameStatus } } });

    expect((await openPage()).initialStats).toEqual({ BASKETBALL: [] });
  });

  it("shows the game when errors came with it", async () => {
    answers.set(GamePageDocument, { data: { game }, errors: [{ message: "part of it failed" }] });

    expect((await openPage()).game.id).toBe("1");
  });

  it("says the game was not found when it is null", async () => {
    answers.set(GamePageDocument, { data: { game: null }, errors: [{}] });

    await expect(openPage()).rejects.toThrow("not found");
  });
});

describe("the game page for a visitor", () => {
  beforeEach(() => {
    readToken.mockResolvedValue(NOBODY);
  });

  it("reads the game and its stats, and no viewer", async () => {
    const props = await openPage();

    expect(sentDocuments()).toEqual([GamePageDocument, GameBasketballStatsDocument]);
    expect(props.currentUserId).toBeNull();
    expect(props.initialStats).toEqual({ BASKETBALL: [] });
  });

  it.each([
    ["is null", { data: { game: null } }],
    ["is private", { data: { game: { ...game, visibility: GameVisibility.PRIVATE } } }],
    ["is missing because the backend answers with an error", { data: null, errors: [{}] }],
  ])("asks to sign in when the game %s", async (_what, answer) => {
    answers.set(GamePageDocument, answer);

    const page = await openGame();
    renderWithMessages(<>{page}</>);

    expect(page).toStrictEqual(
      <PagePerson key="nobody" subject={null}>
        <SignInState />
      </PagePerson>,
    );
    expect(screen.getByRole("heading", { name: "Sign in to see this." })).toBeInTheDocument();
    expect(sentDocuments()).toEqual([GamePageDocument]);
    expect(notFound).not.toHaveBeenCalled();
  });
});

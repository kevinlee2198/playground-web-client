import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ComponentProps } from "react";

const { authRequest, getSession, redirect, notFound, clientProps } = vi.hoisted(() => ({
  authRequest: vi.fn(),
  getSession: vi.fn(),
  redirect: vi.fn(() => {
    throw new Error("redirected");
  }),
  notFound: vi.fn(() => {
    throw new Error("not found");
  }),
  clientProps: vi.fn(),
}));

vi.mock("@/lib/graphql/request", () => ({ authRequest }));
vi.mock("@/lib/auth", () => ({ auth: { api: { getSession } } }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/navigation", () => ({ notFound }));
vi.mock("@/i18n/navigation", () => ({ redirect }));
vi.mock("next-intl/server", () => ({
  getLocale: async () => "en",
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
import { GameBasketballStatsDocument } from "@/app/[locale]/game/[id]/game-stats.generated";
import GameDetailPage from "@/app/[locale]/game/[id]/page";
import type { GameDetailClient } from "@/components/game/live/game-detail-client";
import { GameVisibility } from "@/graphql/enums.generated";
import { basketballGameDetail } from "../../helpers/basketball-game-detail";

type Game = NonNullable<GamePageQuery["game"]>;

const game: Game = {
  ...basketballGameDetail(),
  media: { edges: [], pageInfo: { hasNextPage: true, endCursor: "m1" } },
};
const answers = new Map<unknown, unknown>();

async function openPage() {
  render(await GameDetailPage({ params: Promise.resolve({ locale: "en", id: "1" }) }));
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
  answers.set(GameBasketballStatsDocument, { data: { basketballStats: { edges: [] } } });
  authRequest.mockImplementation(async (document: unknown) => answers.get(document));
  getSession.mockResolvedValue({ user: { id: "s1" } });
});

describe("the game page for someone who is signed in", () => {
  it("reads the game, the viewer and the stats, and hands them on", async () => {
    const props = await openPage();

    expect(authRequest).toHaveBeenCalledWith(GamePageDocument, { id: "1" });
    expect(authRequest).toHaveBeenCalledWith(GameBasketballStatsDocument, { gameId: "1" });
    expect(props.currentUserId).toBe("7");
    expect(props.initialMediaPageInfo).toEqual({ hasNextPage: true, endCursor: "m1" });
    expect(props.initialStats).toEqual({ basketballStats: [] });
    expect(props.game).not.toHaveProperty("media");
  });

  it("asks for the viewer without waiting for the game", async () => {
    authRequest.mockReturnValue(new Promise(() => {}));

    void GameDetailPage({ params: Promise.resolve({ locale: "en", id: "1" }) });

    await vi.waitFor(() =>
      expect(sentDocuments()).toEqual([GamePageDocument, GamePageViewerDocument]),
    );
  });

  it("stays up when the stats could not be read", async () => {
    answers.set(GameBasketballStatsDocument, { data: { basketballStats: null }, errors: [{}] });

    const props = await openPage();

    expect(screen.getByText("the game")).toBeInTheDocument();
    expect(props.initialStats).toEqual({ basketballStats: null });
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
    getSession.mockResolvedValue(null);
  });

  it("sends the same document and nothing else", async () => {
    const props = await openPage();

    expect(sentDocuments()).toEqual([GamePageDocument]);
    expect(props.currentUserId).toBeNull();
    expect(props.initialStats).toEqual({});
  });

  it.each([
    ["is null", null],
    ["is private", { ...game, visibility: GameVisibility.PRIVATE }],
  ])("goes home when the game %s", async (_what, answered) => {
    answers.set(GamePageDocument, { data: { game: answered } });

    await expect(openPage()).rejects.toThrow("redirected");
    expect(redirect).toHaveBeenCalledWith({ href: "/", locale: "en" });
  });
});

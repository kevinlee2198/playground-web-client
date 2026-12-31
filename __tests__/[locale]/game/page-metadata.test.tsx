import { beforeEach, describe, expect, it, vi } from "vitest";
import { MADE_UP_TOKEN } from "../../../tests/fixtures/mock-data/games";
import { NEXT_STOPS } from "../../helpers/render-stops";
import { NOBODY, SIGNED_IN, UNREADABLE, WITHOUT_TOKEN } from "../../helpers/token-results";
import { unknownSport } from "../../helpers/unknown-sport";

const { authExchange, readToken } = vi.hoisted(() => ({ authExchange: vi.fn(), readToken: vi.fn() }));

vi.mock("@/lib/graphql/request", () => ({ authExchange }));
vi.mock("@/lib/graphql/access-token", () => ({ readToken }));
vi.mock("@/lib/auth-client", () => ({
  signInWithKeycloak: vi.fn(),
  useSession: () => ({ data: null, isPending: true }),
}));
vi.mock("@/i18n/navigation", () => ({ useRouter: vi.fn() }));
vi.mock("@/features/game-page/game-detail-client", () => ({ GameDetailClient: () => null }));
vi.mock("@/features/game-page/back-button", () => ({ BackButton: () => null }));
vi.mock("next-intl/server", () => import("../../helpers/server-translations"));

import { GamePageDocument } from "@/features/game-page/game-page.generated";
import { generateMetadata } from "@/app/[locale]/game/[id]/page";

const HIDDEN = { title: "Game Details", robots: { index: false } };
const PRIVATE_GAME = {
  sportType: "BASKETBALL",
  visibility: "PRIVATE",
  metadata: { __typename: "BasketballGameMetadata", basketballFormat: "FIVE_ON_FIVE" },
};

const openMetadata = () =>
  generateMetadata({
    params: Promise.resolve({ locale: "en", id: "1" }),
    searchParams: Promise.resolve({ token: MADE_UP_TOKEN }),
  });

function metadataOf(game: unknown) {
  authExchange.mockResolvedValue({ kind: "answer", data: { game }, errors: [] });
  return openMetadata();
}

beforeEach(() => {
  readToken.mockResolvedValue(SIGNED_IN);
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("game page metadata", () => {
  it("names the sport and the format in words", async () => {
    expect(
      await metadataOf({
        sportType: "BASKETBALL",
        metadata: { __typename: "BasketballGameMetadata", basketballFormat: "FIVE_ON_FIVE" },
      }),
    ).toEqual({ title: "Basketball Game | Playground", description: "Basketball - 5v5" });
    expect(authExchange).toHaveBeenCalledWith(
      GamePageDocument,
      { id: "1", token: MADE_UP_TOKEN },
      { auth: "optional" },
    );
  });

  it("leaves out a format the app does not know", async () => {
    expect(
      await metadataOf({
        sportType: "BASKETBALL",
        metadata: { __typename: "BasketballGameMetadata", basketballFormat: "ONE_ON_ONE" },
      }),
    ).toEqual({ title: "Basketball Game | Playground", description: "Basketball" });
  });

  it("keeps an absent game out of search results", async () => {
    expect(await metadataOf(null)).toEqual(HIDDEN);
  });

  it("a private game has the same title and robots for a visitor as an absent one", async () => {
    expect((await metadataOf(PRIVATE_GAME)).title).toBe("Basketball Game | Playground");

    readToken.mockResolvedValue(NOBODY);

    expect(await metadataOf(PRIVATE_GAME)).toEqual(HIDDEN);
    expect(await metadataOf(null)).toEqual(HIDDEN);
  });

  it("reads nothing when the session cannot be read", async () => {
    authExchange.mockClear();
    readToken.mockResolvedValue(UNREADABLE);

    expect(await openMetadata()).toEqual(HIDDEN);
    expect(authExchange).not.toHaveBeenCalled();
  });

  it("falls back to the general title when the request fails", async () => {
    readToken.mockResolvedValue(WITHOUT_TOKEN);
    authExchange.mockResolvedValue({ kind: "unavailable" });

    expect(await openMetadata()).toEqual({ title: "Game Details" });
  });

  it.each(NEXT_STOPS)("lets %s pass as the same object", async (_what, stop) => {
    authExchange.mockRejectedValue(stop);

    expect(await openMetadata().catch((error: unknown) => error)).toBe(stop);
  });

  it("names no sport the app does not know", async () => {
    expect(await metadataOf(unknownSport)).toEqual({ title: "Game Details" });
  });
});

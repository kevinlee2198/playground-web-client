import { beforeEach, describe, expect, it, vi } from "vitest";
import { MADE_UP_TOKEN, mockSingles, mockUserRef } from "../../../tests/fixtures/mock-data/games";
import { plannedGameFields } from "../../helpers/planned-game-fields";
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

const HIDDEN = { robots: { index: false } };
const PUBLIC_GAME = {
  sportType: "BASKETBALL",
  visibility: "PUBLIC",
  metadata: { __typename: "BasketballGameMetadata", basketballFormat: "FIVE_ON_FIVE" },
  ...plannedGameFields,
  startDate: "2026-03-10T19:00:00Z",
  localStart: "2026-03-10T15:00",
  timeZone: "America/New_York",
};
const PRIVATE_GAME = { ...PUBLIC_GAME, visibility: "PRIVATE" };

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
  it.each(["PUBLIC", "PROTECTED"])("names the sport, the format and the day of a %s game", async (visibility) => {
    expect(await metadataOf({ ...PUBLIC_GAME, visibility })).toEqual({
      title: "Basketball Game | Playground",
      description: "Basketball - 5v5 - Tuesday, Mar 10, 2026",
    });
    expect(authExchange).toHaveBeenCalledWith(
      GamePageDocument,
      { id: "1", token: MADE_UP_TOKEN },
      { auth: "optional" },
    );
  });

  it("leaves out a format the app does not know", async () => {
    expect(
      await metadataOf({
        ...PUBLIC_GAME,
        metadata: { __typename: "BasketballGameMetadata", basketballFormat: "ONE_ON_ONE" },
      }),
    ).toEqual({
      title: "Basketball Game | Playground",
      description: "Basketball - Tuesday, Mar 10, 2026",
    });
  });

  it("names only the sport and the day of a game for anyone with the link", async () => {
    readToken.mockResolvedValue(NOBODY);

    expect(
      await metadataOf({
        ...PUBLIC_GAME,
        visibility: "LINK",
        shareToken: MADE_UP_TOKEN,
        description: "Ann's birthday run",
        place: { name: "Harbor Courts", address: { city: "Boston", state: "MA" } },
        sides: [mockSingles(mockUserRef("8", "Bea Example"))],
      }),
    ).toEqual({
      title: "Basketball Game | Playground",
      description: "Basketball - Tuesday, Mar 10, 2026",
      robots: { index: false },
    });
  });

  it("keeps an absent game out of search results", async () => {
    expect(await metadataOf(null)).toEqual(HIDDEN);
  });

  it.each([
    ["somebody signed in", SIGNED_IN],
    ["a visitor", NOBODY],
  ])("a private game leaves only the app's name for %s, as an absent one does", async (_who, person) => {
    readToken.mockResolvedValue(person);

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
    expect(await metadataOf({ ...PUBLIC_GAME, ...unknownSport })).toEqual({ title: "Game Details" });
  });
});

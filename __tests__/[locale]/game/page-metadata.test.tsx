import { createTranslator } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import { getMessageFallback } from "@/i18n/message-fallback";
import messages from "../../../messages/en.json";
import { unknownSport } from "../../helpers/unknown-sport";

const { authRequest } = vi.hoisted(() => ({ authRequest: vi.fn() }));

vi.mock("@/lib/graphql/request", () => ({ authRequest }));
vi.mock("@/lib/graphql/access-token", () => ({ currentSession: vi.fn() }));
vi.mock("@/i18n/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/components/game/live/game-detail-client", () => ({ GameDetailClient: () => null }));
vi.mock("@/components/game/game-detail-hero", () => ({ GameDetailHero: () => null }));
vi.mock("@/components/game/back-button", () => ({ BackButton: () => null }));
vi.mock("next-intl/server", () => ({
  getLocale: async () => "en",
  getTranslations: async () =>
    createTranslator({ locale: "en", messages, getMessageFallback, onError: () => {} }),
}));

import { GamePageDocument } from "@/app/[locale]/game/[id]/game-page.generated";
import { generateMetadata } from "@/app/[locale]/game/[id]/page";

function metadataOf(game: unknown) {
  authRequest.mockResolvedValue({ data: { game } });
  return generateMetadata({ params: Promise.resolve({ locale: "en", id: "1" }) });
}

describe("game page metadata", () => {
  it("names the sport and the format in words", async () => {
    expect(
      await metadataOf({
        sportType: "BASKETBALL",
        metadata: { __typename: "BasketballGameMetadata", basketballFormat: "FIVE_ON_FIVE" },
      }),
    ).toEqual({ title: "Basketball Game | Playground", description: "Basketball - 5v5" });
    expect(authRequest).toHaveBeenCalledWith(GamePageDocument, { id: "1" });
  });

  it("leaves out a format the app does not know", async () => {
    expect(
      await metadataOf({
        sportType: "BASKETBALL",
        metadata: { __typename: "BasketballGameMetadata", basketballFormat: "ONE_ON_ONE" },
      }),
    ).toEqual({ title: "Basketball Game | Playground", description: "Basketball" });
  });

  it.each([
    ["the game is null", () => authRequest.mockResolvedValue({ data: { game: null } })],
    ["the request fails", () => authRequest.mockRejectedValue(new Error("500"))],
  ])("falls back to the general title when %s", async (_when, answer) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    answer();

    expect(
      await generateMetadata({ params: Promise.resolve({ locale: "en", id: "1" }) }),
    ).toEqual({ title: "Game Details" });
  });

  it("names no sport the app does not know", async () => {
    expect(await metadataOf(unknownSport)).toEqual({ title: "Game Details" });
  });
});

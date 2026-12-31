import { screen } from "@testing-library/react";
import type { ComponentProps } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithMessages } from "../../helpers/render-with-messages";
import { SIGNED_IN } from "../../helpers/token-results";

const { authExchange, notFound, formProps, address } = vi.hoisted(() => ({
  authExchange: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error("not found");
  }),
  formProps: vi.fn(),
  address: { current: "" },
}));

vi.mock("@/components/auth/load-viewer-id", () => ({
  loadViewerId: async () => ({ kind: "loaded", data: "me" }),
}));
vi.mock("@/lib/graphql/request", () => ({ authExchange }));
vi.mock("@/lib/graphql/access-token", () => ({ readToken: async () => SIGNED_IN }));
vi.mock("@/components/auth/load-account-state", () => import("../../helpers/active-account"));
vi.mock("next/navigation", () => ({
  notFound,
  useSearchParams: () => new URLSearchParams(address.current),
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: ComponentProps<"a">) => <a href={href}>{children}</a>,
  useRouter: vi.fn(),
}));
vi.mock("@/lib/auth-client", () => ({
  signInWithKeycloak: vi.fn(),
  useSession: () => ({ data: null, isPending: true }),
}));
vi.mock("next-intl/server", () => import("../../helpers/server-translations"));
vi.mock("@/features/game-page/back-button", () => ({ BackButton: () => null }));
vi.mock("@/features/game-page/form/played-game-form", () => ({
  PlayedGameForm: (props: object) => {
    formProps(props);
    return null;
  },
}));

import PlayedGamePage from "@/app/[locale]/game/played/page";
import { mockVenue } from "../../../tests/fixtures/mock-data/venue";

async function open(query: string) {
  address.current = query;
  const searchParams = Promise.resolve(Object.fromEntries(new URLSearchParams(query)));
  renderWithMessages(<>{await PlayedGamePage({ searchParams })}</>);
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  authExchange.mockResolvedValue({ kind: "answer", data: { venue: mockVenue() }, errors: [] });
});

describe("the page for a played game", () => {
  it.each([
    [
      "sport=BASKETBALL&format=THREE_ON_THREE&day=2026-07-04",
      { sportType: "BASKETBALL", format: "THREE_ON_THREE", day: "2026-07-04" },
    ],
    ["sport=BASKETBALL&format=SINGLES&day=2026-02-31", { sportType: "BASKETBALL" }],
    ["sport=CHESS&format=SINGLES&day=today", {}],
    ["", {}],
  ])("opens with what the address %s says, as far as it can be used", async (query, expected) => {
    await open(query);

    expect(formProps.mock.lastCall![0]).toEqual({
      viewerId: "me",
      venue: null,
      sportType: undefined,
      format: undefined,
      day: undefined,
      ...expected,
    });
  });

  it("opens with the venue of the address, and takes it along to planning", async () => {
    await open("venue=9&sport=BASKETBALL");

    expect(formProps.mock.lastCall![0]).toMatchObject({ venue: mockVenue() });
    expect(screen.getByRole("link", { name: "Plan a game" })).toHaveAttribute(
      "href",
      "/game?venue=9",
    );
  });

  it("is not found for a venue that does not exist", async () => {
    authExchange.mockResolvedValue({ kind: "answer", data: { venue: null }, errors: [] });

    await expect(open("venue=9")).rejects.toThrow("not found");
  });
});

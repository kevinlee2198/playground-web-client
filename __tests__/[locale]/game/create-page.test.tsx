import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithMessages } from "../../helpers/render-with-messages";
import { NOBODY, SIGNED_IN } from "../../helpers/token-results";

const { authExchange, readToken, notFound, formProps, loadGroupsToAddTo } = vi.hoisted(() => ({
  authExchange: vi.fn(),
  readToken: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error("not found");
  }),
  formProps: vi.fn(),
  loadGroupsToAddTo: vi.fn(),
}));

vi.mock("@/features/game-page/reads/load-groups-to-add-to", () => ({ loadGroupsToAddTo }));
vi.mock("@/lib/graphql/request", () => ({ authExchange }));
vi.mock("@/lib/graphql/access-token", () => ({ readToken }));
vi.mock("@/components/auth/load-account-state", () => import("../../helpers/active-account"));
vi.mock("next/navigation", () => ({ notFound, useSearchParams: () => new URLSearchParams() }));
vi.mock("@/i18n/navigation", () => ({ Link: () => null, useRouter: vi.fn() }));
vi.mock("@/lib/auth-client", () => ({
  signInWithKeycloak: vi.fn(),
  useSession: () => ({ data: null, isPending: true }),
}));
vi.mock("next-intl/server", () => import("../../helpers/server-translations"));
vi.mock("@/features/game-page/back-button", () => ({ BackButton: () => null }));
vi.mock("@/features/game-page/form/create-game-form", () => ({
  CreateGameForm: (props: object) => {
    formProps(props);
    return null;
  },
}));

import CreateGamePage from "@/app/[locale]/game/(plan)/page";
import { ChosenVenueDocument } from "@/features/game-page/reads/chosen-venue.generated";
import { sundayTennis, tuesdayHoops } from "../../../tests/fixtures/mock-data/groups";
import { mockVenue } from "../../../tests/fixtures/mock-data/venue";

async function open(searchParams: { venue?: string | string[]; group?: string | string[] }) {
  renderWithMessages(<>{await CreateGamePage({ searchParams: Promise.resolve(searchParams) })}</>);
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  readToken.mockResolvedValue(SIGNED_IN);
  loadGroupsToAddTo.mockResolvedValue({ kind: "loaded", data: [tuesdayHoops, sundayTennis] });
});

describe("the page for a new game", () => {
  it.each([
    ["the group of the address chosen", { group: "group-2" }, sundayTennis],
    ["none chosen without one", {}, undefined],
    ["none chosen for a group the person cannot add a game to", { group: "group-9" }, undefined],
    ["none chosen for two groups", { group: ["group-1", "group-2"] }, undefined],
  ])("opens with the person's groups, and %s", async (_what, searchParams, openedFrom) => {
    await open(searchParams);

    const props = formProps.mock.lastCall![0];
    expect(props.groups).toEqual([tuesdayHoops, sundayTennis]);
    expect(props.openedFrom).toEqual(openedFrom);
  });

  it("opens without the groups when they could not be read", async () => {
    loadGroupsToAddTo.mockResolvedValue({ kind: "failed" });

    await open({ group: "group-2" });

    expect(formProps.mock.lastCall![0]).toMatchObject({
      groups: null,
      openedFrom: undefined,
      askedGroupId: "group-2",
    });
  });

  it("opens with the venue of the address", async () => {
    authExchange.mockResolvedValue({ kind: "answer", data: { venue: mockVenue() }, errors: [] });

    await open({ venue: "9" });

    expect(authExchange).toHaveBeenCalledExactlyOnceWith(
      ChosenVenueDocument,
      { id: "9" },
      { auth: "required" },
    );
    expect(formProps).toHaveBeenLastCalledWith(expect.objectContaining({ venue: mockVenue() }));
  });

  it.each([{}, { venue: "" }, { venue: ["9", "10"] }])(
    "opens without a place, and reads none, for %j",
    async (searchParams) => {
      await open(searchParams);

      expect(authExchange).not.toHaveBeenCalled();
      expect(formProps).toHaveBeenLastCalledWith(expect.objectContaining({ venue: null }));
    },
  );

  it("is not found for a venue that does not exist", async () => {
    authExchange.mockResolvedValue({ kind: "answer", data: { venue: null }, errors: [] });

    await expect(open({ venue: "9" })).rejects.toThrow("not found");
  });

  it("says that it couldn't load when the venue could not be read", async () => {
    authExchange.mockResolvedValue({ kind: "unavailable" });

    await open({ venue: "9" });

    expect(screen.getByRole("heading", { name: "This page couldn't load." })).toBeInTheDocument();
    expect(formProps).not.toHaveBeenCalled();
  });

  it("reads no venue for somebody who has to sign in first", async () => {
    readToken.mockResolvedValue(NOBODY);

    await open({ venue: "9" });

    expect(screen.getByRole("heading", { name: "Sign in to see this." })).toBeInTheDocument();
    expect(authExchange).not.toHaveBeenCalled();
  });
});

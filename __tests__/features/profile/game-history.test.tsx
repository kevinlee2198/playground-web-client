import { screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { createTranslator } from "next-intl";
import { expect, it, vi } from "vitest";
import messages from "../../../messages/en.json";
import { basketballGameCard } from "../../helpers/basketball-game-card";
import { renderWithMessages } from "../../helpers/render-with-messages";

vi.mock("next-intl/server", () => ({
  getTranslations: async (namespace: "profile.games") =>
    createTranslator({ locale: "en", messages, namespace }),
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href }: { children: ReactNode; href: string }) => <a href={href}>{children}</a>,
  useRouter: () => ({ refresh: vi.fn() }),
}));

import { GameHistory } from "@/features/profile/game-history";

const lastPage = { hasNextPage: false };

it("shows the games", async () => {
  renderWithMessages(
    await GameHistory({
      games: { edges: [{ node: basketballGameCard() }], pageInfo: lastPage },
      isOwnProfile: false,
    }),
  );
  expect(screen.getByText("Team Alpha")).toBeInTheDocument();
});

it("does not name who you follow on its cards", async () => {
  const ann = { id: "7", username: "ann", displayName: "Ann", profilePicture: null };
  renderWithMessages(
    await GameHistory({
      games: {
        edges: [{ node: basketballGameCard({ viewerFollowingUsers: { nodes: [ann] } }) }],
        pageInfo: lastPage,
      },
      isOwnProfile: false,
    }),
  );
  expect(screen.getByText("Team Alpha")).toBeInTheDocument();
  expect(screen.queryByText("Ann played")).not.toBeInTheDocument();
});

it("offers to add a played game where the person's own profile has none", async () => {
  renderWithMessages(
    await GameHistory({ games: { edges: [], pageInfo: lastPage }, isOwnProfile: true }),
  );
  expect(screen.getByRole("link", { name: "Add a played game" })).toHaveAttribute(
    "href",
    "/game/played",
  );
});

it("says there are no games when there are none", async () => {
  renderWithMessages(
    await GameHistory({ games: { edges: [], pageInfo: lastPage }, isOwnProfile: false }),
  );
  expect(screen.getByText("No games yet.")).toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Add a played game" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
});

it("offers to try again, and does not say there are no games, when they could not be read", async () => {
  renderWithMessages(await GameHistory({ games: null, isOwnProfile: false }));
  expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  expect(screen.queryByText("No games yet.")).not.toBeInTheDocument();
});

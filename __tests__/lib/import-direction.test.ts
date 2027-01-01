// @vitest-environment node
import { describe, expect, it } from "vitest";
import { refusals } from "../helpers/eslint-refusals";

const SHARED = "src/components/playground/end-of-list.tsx";
const GAME = "src/features/game/game-card.tsx";
const GAME_PAGE = "src/features/game-page/game-detail-client.tsx";
const PEOPLE = "src/features/people/follow-button.tsx";
const PEOPLE_READ = "src/features/people/reads/read-followers.ts";

describe("app imports features, and features import shared code", { timeout: 60_000 }, () => {
  it.each([
    ["shared code to import a feature", SHARED, 'import "@/features/game/game-card";', /Shared code/],
    ["a relative path", SHARED, 'import "../../features/game/game-card";', /Shared code/],
    [
      "an import of a type",
      SHARED,
      'import type { GameCard } from "@/features/game/game-card"; export type A = typeof GameCard;',
      /Shared code/,
    ],
    [
      "a dynamic import",
      SHARED,
      'export const load = () => import("@/features/game/game-card");',
      /Shared code/,
    ],
    [
      "a folder added later to import a feature",
      "src/added-later/example.ts",
      'import "@/features/game/game-card";',
      /Shared code/,
    ],
    ["a feature to import a page folder", GAME_PAGE, 'import "@/app/[locale]/game/(plan)/page";', /Only app\//],
    ["game to import game-page", GAME, 'import "@/features/game-page/team-card";', /stand on game,/],
    ["people to import another feature", PEOPLE, 'import "@/features/game/game-card";', /stand on people,/],
  ])("ESLint does not allow %s", async (_what, filePath, code, message) => {
    expect(await refusals(code, filePath)).toEqual([expect.stringMatching(message)]);
  });

  it.each([
    [
      "a feature to import the type of its route",
      PEOPLE_READ,
      'import type { GET } from "@/app/api/read/followers/route"; export type A = typeof GET;',
    ],
    ["game-page to import game", GAME_PAGE, 'import "@/features/game/game-card";'],
  ])("ESLint allows %s", async (_what, filePath, code) => {
    expect(await refusals(code, filePath)).toEqual([]);
  });
});

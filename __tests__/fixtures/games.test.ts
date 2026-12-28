import { expect, it } from "vitest";
import { buildConnection } from "../../tests/fixtures/mock-data/connection";
import {
  mockGame,
  mockIndividual,
  mockUserRef,
  type MockGame,
} from "../../tests/fixtures/mock-data/games";
import { TEST_BACKEND_USER_ID } from "../../tests/fixtures/test-ids";

const singlesWith = (userId: string, overrides?: Partial<MockGame>) =>
  mockGame({
    metadata: {
      __typename: "TennisGameMetadata",
      tennisFormat: "SINGLES",
      tennisBestOf: 3,
      tiebreakFinalSet: true,
    },
    participants: buildConnection([mockIndividual({ participant: mockUserRef(userId, "Test Player") })]),
    ...overrides,
  });

it("lets the viewer of a mocked game join only while they do not play in it", () => {
  expect(singlesWith("somebody-else").canJoin).toBe(true);
  expect(singlesWith(TEST_BACKEND_USER_ID).canJoin).toBe(false);
  expect(singlesWith(TEST_BACKEND_USER_ID, { canJoin: true }).canJoin).toBe(true);
});

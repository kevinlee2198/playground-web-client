import { expect, it } from "vitest";
import { buildConnection } from "../../tests/fixtures/mock-data/connection";
import {
  mockGame,
  mockIndividual,
  mockTeam,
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

it("lets the viewer of a mocked game leave only while they play in it, alone or in a team", () => {
  const teamWith = (userId: string) =>
    mockGame({
      participants: buildConnection([
        mockTeam({ id: "empty" }),
        mockTeam({ id: "full", roster: [mockUserRef(userId, "Test Player")] }),
      ]),
    });

  expect(singlesWith("somebody-else").canLeave).toBe(false);
  expect(teamWith("somebody-else").canLeave).toBe(false);
  expect(singlesWith(TEST_BACKEND_USER_ID).canLeave).toBe(true);
  expect(teamWith(TEST_BACKEND_USER_ID).canLeave).toBe(true);
  expect(singlesWith(TEST_BACKEND_USER_ID, { canLeave: false }).canLeave).toBe(false);
});

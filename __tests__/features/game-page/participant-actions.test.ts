import { vi } from "vitest";

vi.mock("@/lib/graphql/access-token", () => import("../../helpers/accepted-token"));
vi.mock("@/lib/env", () => ({ env: { API_SERVER_URL: "http://backend" } }));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));

import {
  AddAthleteDocument,
  AddSideDocument,
  MoveAthleteDocument,
  RemoveAthletesDocument,
  RemoveSideDocument,
} from "@/features/game-page/game-participants.generated";
import {
  addAthlete,
  addSide,
  moveAthlete,
  removeAthletes,
  removeSide,
} from "@/features/game-page/participant-actions";
import { describeChange, stubBackend } from "../../helpers/game-action";

stubBackend();

const newTeam = {
  requestId: "request-1",
  gameId: "1",
  name: "Team B",
  description: "A great team",
};

const newAthlete = {
  requestId: "request-2",
  gameId: "1",
  sideId: "42",
  athlete: { userId: "10" },
};

const newPlace = { athleteId: "55", sideId: "43" };

const leavingAthletes = { gameId: "1", athleteIds: ["55"] };

describeChange("addSide", {
  call: (owner) => addSide(owner, newTeam),
  document: AddSideDocument,
  answer: { addSide: { __typename: "AddSideResponse" } },
  input: newTeam,
  checksInput: true,
});

describeChange("addAthlete", {
  call: (owner) => addAthlete(owner, newAthlete),
  document: AddAthleteDocument,
  answer: { addAthlete: { __typename: "AddAthleteResponse" } },
  input: newAthlete,
  checksInput: true,
});

describeChange("moveAthlete", {
  call: (owner) => moveAthlete(owner, newPlace),
  document: MoveAthleteDocument,
  answer: { moveAthlete: { __typename: "MoveAthleteResponse" } },
  input: newPlace,
});

describeChange("removeAthletes", {
  call: (owner) => removeAthletes(owner, leavingAthletes),
  document: RemoveAthletesDocument,
  answer: { removeAthletes: { __typename: "RemoveAthletesResponse" } },
  input: leavingAthletes,
});

describeChange("removeSide", {
  call: (owner) => removeSide(owner, { id: "42" }),
  document: RemoveSideDocument,
  answer: { removeSide: { __typename: "RemoveSideResponse" } },
  input: { id: "42" },
});

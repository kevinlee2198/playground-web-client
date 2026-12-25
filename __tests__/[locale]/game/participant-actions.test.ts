import { vi } from "vitest";

vi.mock("@/lib/graphql/access-token", () => import("../../helpers/accepted-token"));
vi.mock("@/lib/env", () => ({ env: { API_SERVER_URL: "http://backend" } }));
vi.mock("next/cache", () => ({ refresh: vi.fn(), revalidatePath: vi.fn() }));

import {
  AddGameParticipantDocument,
  AddUserToTeamInstanceDocument,
  RemoveGameParticipantDocument,
  RemoveUserFromTeamInstanceDocument,
  UpdateGameParticipantsDocument,
} from "@/app/[locale]/game/game-participants.generated";
import {
  addIndividualParticipant,
  addTeamParticipant,
  joinTeam,
  leaveTeam,
  removeIndividualParticipant,
  removeTeamParticipant,
  updateParticipantScores,
} from "@/app/[locale]/game/participant-actions";
import { describeChange, describeMutation, stubBackend } from "../../helpers/game-action";

stubBackend();

const newTeam = {
  requestId: "request-1",
  gameId: "1",
  name: "Team B",
  description: "A great team",
};

describeChange("addTeamParticipant", {
  call: (owner) => addTeamParticipant(owner, newTeam),
  document: AddGameParticipantDocument,
  answer: { addGameParticipant: { __typename: "AddGameParticipantResponse" } },
  input: { teamInstance: newTeam },
  checksInput: true,
});

describeChange("addIndividualParticipant", {
  call: (owner) => addIndividualParticipant(owner, { gameId: "1", userId: "10" }),
  document: AddGameParticipantDocument,
  answer: { addGameParticipant: { __typename: "AddGameParticipantResponse" } },
  input: { individual: { gameId: "1", userId: "10" } },
  checksInput: true,
});

describeChange("joinTeam", {
  call: (owner) => joinTeam(owner, { teamInstanceId: "42", userId: "10" }),
  document: AddUserToTeamInstanceDocument,
  answer: { addUserToTeamInstance: { __typename: "AddUserToTeamInstanceResponse" } },
  input: { teamInstanceId: "42", userId: "10" },
  checksInput: true,
});

describeChange("leaveTeam", {
  call: (owner) => leaveTeam(owner, { teamInstanceId: "42", userId: "10" }),
  document: RemoveUserFromTeamInstanceDocument,
  answer: { removeUserFromTeamInstance: { __typename: "RemoveUserFromTeamInstanceResponse" } },
  input: { teamInstanceId: "42", userId: "10" },
});

describeChange("removeTeamParticipant", {
  call: (owner) => removeTeamParticipant(owner, { id: "42" }),
  document: RemoveGameParticipantDocument,
  answer: { removeGameParticipant: { __typename: "RemoveGameParticipantResponse" } },
  input: { teamInstance: { id: "42" } },
});

describeChange("removeIndividualParticipant", {
  call: (owner) => removeIndividualParticipant(owner, { id: "55" }),
  document: RemoveGameParticipantDocument,
  answer: { removeGameParticipant: { __typename: "RemoveGameParticipantResponse" } },
  input: { individual: { id: "55" } },
});

const scores = {
  answer: {
    updateGameParticipants: {
      __typename: "UpdateGameParticipantsResponse" as const,
      participants: [],
    },
  },
  document: UpdateGameParticipantsDocument,
  result: { success: true },
  failure: "Failed to update scores",
};

describeMutation("updateParticipantScores for teams", {
  ...scores,
  call: () =>
    updateParticipantScores([
      { id: "1", isTeam: true, metadata: { basketball: { score: 10 } } },
      { id: "2", isTeam: true, metadata: { basketball: { score: 20 } } },
    ]),
  input: {
    teamInstances: {
      teamInstances: [
        { id: "1", metadata: { basketball: { score: 10 } } },
        { id: "2", metadata: { basketball: { score: 20 } } },
      ],
    },
  },
});

describeMutation("updateParticipantScores for individuals", {
  ...scores,
  call: () =>
    updateParticipantScores([
      {
        id: "10",
        isTeam: false,
        metadata: { tennis: { setsWon: 2, sets: [{ gamesWon: 6, tiebreakPoints: null }] } },
      },
    ]),
  input: {
    individuals: {
      individuals: [
        {
          id: "10",
          metadata: { tennis: { setsWon: 2, sets: [{ gamesWon: 6, tiebreakPoints: null }] } },
        },
      ],
    },
  },
});

describeMutation("updateParticipantScores without entries", {
  ...scores,
  call: () => updateParticipantScores([]),
  input: { teamInstances: { teamInstances: [] } },
});

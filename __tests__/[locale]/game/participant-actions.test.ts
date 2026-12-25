import { vi } from "vitest";

vi.mock("@/lib/graphql/access-token", () => import("../../helpers/accepted-token"));
vi.mock("@/lib/env", () => ({ env: { API_SERVER_URL: "http://backend" } }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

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
import { describeMutation, stubBackend } from "../../helpers/game-action";

const team = { __typename: "TeamInstance", id: "42" } as const;
const individual = { __typename: "IndividualParticipant", id: "55" } as const;

stubBackend();

const newTeam = {
  requestId: "request-1",
  gameId: "1",
  name: "Team B",
  description: "A great team",
  userIds: ["10", "11"],
};

describeMutation("addTeamParticipant", {
  call: () => addTeamParticipant(newTeam),
  document: AddGameParticipantDocument,
  answer: {
    addGameParticipant: {
      __typename: "AddGameParticipantResponse",
      participant: team,
    },
  },
  input: { teamInstance: newTeam },
  result: { success: true, participantId: "42" },
  failure: "Failed to add team participant",
});

describeMutation("addTeamParticipant without a description", {
  call: () =>
    addTeamParticipant({
      requestId: "request-1",
      gameId: "1",
      name: "Team A",
      description: undefined,
    }),
  document: AddGameParticipantDocument,
  answer: {
    addGameParticipant: {
      __typename: "AddGameParticipantResponse",
      participant: team,
    },
  },
  input: { teamInstance: { requestId: "request-1", gameId: "1", name: "Team A" } },
  result: { success: true, participantId: "42" },
  failure: "Failed to add team participant",
});

describeMutation("addIndividualParticipant", {
  call: () => addIndividualParticipant({ gameId: "1", userId: "10" }),
  document: AddGameParticipantDocument,
  answer: {
    addGameParticipant: {
      __typename: "AddGameParticipantResponse",
      participant: individual,
    },
  },
  input: { individual: { gameId: "1", userId: "10" } },
  result: { success: true, participantId: "55" },
  failure: "Failed to add individual participant",
});

describeMutation("joinTeam", {
  call: () => joinTeam({ teamInstanceId: "42", userId: "10" }),
  document: AddUserToTeamInstanceDocument,
  answer: {
    addUserToTeamInstance: {
      __typename: "AddUserToTeamInstanceResponse",
      teamInstance: { id: "42" },
    },
  },
  input: { teamInstanceId: "42", userId: "10" },
  result: { success: true },
  failure: "Failed to join team",
});

describeMutation("leaveTeam", {
  call: () => leaveTeam({ teamInstanceId: "42", userId: "10" }),
  document: RemoveUserFromTeamInstanceDocument,
  answer: {
    removeUserFromTeamInstance: {
      __typename: "RemoveUserFromTeamInstanceResponse",
      teamInstance: { id: "42" },
    },
  },
  input: { teamInstanceId: "42", userId: "10" },
  result: { success: true },
  failure: "Failed to leave team",
});

describeMutation("removeTeamParticipant", {
  call: () => removeTeamParticipant({ id: "42" }),
  document: RemoveGameParticipantDocument,
  answer: {
    removeGameParticipant: {
      __typename: "RemoveGameParticipantResponse",
      id: "42",
    },
  },
  input: { teamInstance: { id: "42" } },
  result: { success: true },
  failure: "Failed to remove team participant",
});

describeMutation("removeIndividualParticipant", {
  call: () => removeIndividualParticipant({ id: "55" }),
  document: RemoveGameParticipantDocument,
  answer: {
    removeGameParticipant: {
      __typename: "RemoveGameParticipantResponse",
      id: "55",
    },
  },
  input: { individual: { id: "55" } },
  result: { success: true },
  failure: "Failed to remove individual participant",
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

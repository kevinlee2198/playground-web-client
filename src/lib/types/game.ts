import type { GameSortField, SortDirection } from "@/graphql/enums.generated";
import type { GameUser_User_Fragment } from "@/graphql/game.generated";
import type { ParticipantMetadataInput } from "@/graphql/inputs.generated";

export type UserRef = GameUser_User_Fragment;

export function isUserRef<T extends { __typename: string }>(
  member: T | null,
): member is Extract<T, { __typename: "User" }> {
  return member?.__typename === "User";
}

export interface UpdateParticipantScoreEntry {
  id: string;
  isTeam: boolean;
  metadata: ParticipantMetadataInput;
}

export interface ParticipantActionResult {
  success: boolean;
  participantId?: string;
  errorType?: string;
  message?: string;
}

export interface GameSortParams {
  field: GameSortField;
  direction: SortDirection;
}

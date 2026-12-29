import type { GameSortField, SortDirection } from "@/graphql/enums.generated";
import type { UserRefFragment } from "@/graphql/user.generated";

export type UserRef = UserRefFragment;

export interface GameSortParams {
  field: GameSortField;
  direction: SortDirection;
}

export interface StatsNode {
  id: string;
  user: { __typename: "User"; id: string } | { __typename: "HiddenUser" };
}

export type UserStatsRow<T extends StatsNode> = T & {
  user: Extract<T["user"], { __typename: "User" }>;
};

export function isUserStatsRow<T extends StatsNode>(row: T): row is UserStatsRow<T> {
  return row.user.__typename === "User";
}

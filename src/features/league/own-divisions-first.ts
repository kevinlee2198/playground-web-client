import type { OwnTeamFragment } from "./league-page.generated";

export function ownDivisionsFirst<T>(
  things: T[],
  divisionIdOf: (thing: T) => string | undefined,
  ownTeams: OwnTeamFragment[],
): T[] {
  const isOwn = (thing: T) => ownTeams.some(({ division }) => division && division.id === divisionIdOf(thing));
  return [...things.filter(isOwn), ...things.filter((thing) => !isOwn(thing))];
}

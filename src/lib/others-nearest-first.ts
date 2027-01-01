export function othersNearestFirst<T>(all: readonly T[], one: T): T[] {
  const index = all.indexOf(one);
  return [...all.slice(index + 1), ...all.slice(0, index).toReversed()];
}

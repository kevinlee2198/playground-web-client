export function shownPart({ seasonId, divisionId }: { seasonId: string; divisionId?: string }) {
  return [seasonId, divisionId].join();
}

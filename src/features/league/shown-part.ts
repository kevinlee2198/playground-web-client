interface ShownPart {
  seasonId: string;
  divisionId?: string;
}

export function shownPart({ seasonId, divisionId }: ShownPart) {
  return [seasonId, divisionId].join();
}

export function partInAddress({ seasonId, divisionId }: ShownPart) {
  return `season=${seasonId}${divisionId ? `&division=${divisionId}` : ""}`;
}

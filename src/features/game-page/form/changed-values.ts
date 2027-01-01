import type { PickedPlace } from "@/lib/place";

export function changedValues<Values extends object>(
  opened: Values,
  value: Values,
): Partial<Values> {
  const names = Object.keys(value) as (keyof Values)[];
  return Object.fromEntries(
    names
      .filter((name) => (opened[name] ?? null) !== (value[name] ?? null))
      .map((name) => [name, value[name] ?? null]),
  ) as Partial<Values>;
}

export function changedCourt(
  { place, court }: { place?: PickedPlace | null; court?: string },
  shown: string,
) {
  if (place !== undefined) return shown || undefined;
  return court === "" ? null : court;
}

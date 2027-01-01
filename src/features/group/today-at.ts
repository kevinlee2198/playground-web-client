export function todayAt(timezone: string): string {
  return Temporal.Now.plainDateISO(timezone).toString();
}

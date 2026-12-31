const OLDEST = 120;

export interface EnteredDate {
  month: string | null;
  day: string;
  year: string;
}

function isRealDay(day: string) {
  const midnight = new Date(`${day}T00:00:00Z`);
  return !Number.isNaN(midnight.getTime()) && midnight.toISOString().startsWith(day);
}

function ageOn(today: string, birthDate: string) {
  const years = Number(today.slice(0, 4)) - Number(birthDate.slice(0, 4));
  return today.slice(5) < birthDate.slice(5) ? years - 1 : years;
}

/** The age is counted in UTC, as the server counts it. */
export function readBirthDate(
  { month, day, year }: EnteredDate,
  now: Date,
): { birthDate: string; age: number } | null {
  const birthDate = [
    year.trim().padStart(4, "0"),
    (month ?? "").padStart(2, "0"),
    day.trim().padStart(2, "0"),
  ].join("-");
  if (!isRealDay(birthDate)) return null;
  const age = ageOn(now.toISOString().slice(0, 10), birthDate);
  return age >= 0 && age <= OLDEST ? { birthDate, age } : null;
}

export type RollDirection = "up" | "down";

export interface RollCell {
  from: string;
  to: string;
  direction: RollDirection;
}

const NUMBER = /((?<![\d.])[-\u2212]?\d+(?:\.\d+)?)/;

function directionOf(from: string, to: string): RollDirection {
  const toNumber = (text: string) => Number(text.replace("\u2212", "-"));
  return toNumber(to) < toNumber(from) ? "down" : "up";
}

function numberCells(from: string, to: string): RollCell[] {
  const direction = directionOf(from, to);
  const width = Math.max(from.length, to.length);
  return Array.from({ length: width }, (_, i) => ({
    from: from.charAt(i - width + from.length),
    to: to.charAt(i - width + to.length),
    direction,
  }));
}

export function rollPlan(from: string, to: string): RollCell[] | null {
  if (from === to) return null;

  const fromParts = from.split(NUMBER);
  const toParts = to.split(NUMBER);
  const sameShape =
    fromParts.length === toParts.length &&
    fromParts.every((part, i) => i % 2 === 1 || part === toParts[i]);
  if (!sameShape) return [{ from, to, direction: directionOf(from, to) }];

  return fromParts.flatMap((part, i): RollCell[] => {
    if (i % 2 === 1) return numberCells(part, toParts[i]);
    return part === "" ? [] : [{ from: part, to: part, direction: "up" }];
  });
}

import type { InputKind } from "@/lib/stats/definition";

export function allowedText(text: string, kind: Exclude<InputKind, "flag">): string {
  switch (kind) {
    case "count":
      return text.replace(/\D/g, "");
    case "signedYards":
      return text
        .replace(/[−–]/g, "-")
        .replace(/[^\d-]/g, "")
        .replace(/(?!^)-/g, "");
    case "innings":
      return text
        .replace(/,/g, ".")
        .replace(/[^\d.]/g, "")
        .replace(/(\.\d?).*/, "$1");
  }
}

export function valueOfText(text: string): number | null | undefined {
  if (text === "") return null;
  return text === "-" || text === "." ? undefined : Number(text);
}

export function textOfValue(value: number | null): string {
  return value === null ? "" : String(value);
}

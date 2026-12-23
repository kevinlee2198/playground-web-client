export type MessageTree = { [key: string]: string | MessageTree };

export function messageEntries(
  tree: MessageTree,
  prefix = "",
): { key: string; text: string }[] {
  return Object.entries(tree).flatMap(([key, value]) =>
    typeof value === "string"
      ? { key: prefix + key, text: value }
      : messageEntries(value, `${prefix}${key}.`),
  );
}

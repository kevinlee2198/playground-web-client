import type { GameMetadataFragment } from "@/graphql/game.generated";

export function withoutRules(metadata: GameMetadataFragment): GameMetadataFragment {
  return Object.fromEntries(
    Object.entries(metadata).map(([name, value]) => [
      name,
      name === "__typename" || name.endsWith("Format") ? value : null,
    ]),
  ) as GameMetadataFragment;
}

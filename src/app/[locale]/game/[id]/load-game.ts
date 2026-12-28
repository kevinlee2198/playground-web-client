import { GameVisibility } from "@/graphql/enums.generated";
import type { Viewer } from "@/lib/graphql/access-token";
import { readFor } from "@/lib/graphql/read-for";
import { cache } from "react";
import { GamePageDocument } from "./game-page.generated";

const loadGame = cache((id: string) =>
  readFor("anyone", GamePageDocument, { id }, ({ game }) => game),
);

export async function loadVisibleGame(id: string, viewer: Viewer | null) {
  const game = await loadGame(id);
  const isHidden =
    !viewer && game.kind === "loaded" && game.data.visibility === GameVisibility.PRIVATE;
  return isHidden ? { kind: "notFound" as const } : game;
}

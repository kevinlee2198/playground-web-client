import { GameVisibility } from "@/graphql/enums.generated";
import type { Viewer } from "@/lib/graphql/access-token";
import { authRequest } from "@/lib/graphql/request";
import { cache } from "react";
import { GamePageDocument, GamePageViewerDocument } from "./game-page.generated";

const loadGame = cache(async (id: string) => {
  const { data } = await authRequest(GamePageDocument, { id });
  return data?.game ?? null;
});

export async function loadVisibleGame(id: string, viewer: Viewer | null) {
  const game = await loadGame(id);
  return viewer || game?.visibility !== GameVisibility.PRIVATE ? game : null;
}

export async function loadViewerId(): Promise<string | null> {
  const { data } = await authRequest(GamePageViewerDocument);
  return data?.me?.id ?? null;
}

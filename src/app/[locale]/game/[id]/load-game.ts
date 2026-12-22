import { authRequest } from "@/lib/graphql/request";
import { cache } from "react";
import { GamePageDocument, GamePageViewerDocument } from "./game-page.generated";

export const loadGame = cache(async (id: string) => {
  const { data } = await authRequest(GamePageDocument, { id });
  return data?.game ?? null;
});

export async function loadViewerId(): Promise<string | null> {
  const { data } = await authRequest(GamePageViewerDocument);
  return data?.me?.id ?? null;
}

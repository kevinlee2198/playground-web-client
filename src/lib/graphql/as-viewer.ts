import "server-only";
import { readToken, type TokenResult, type Viewer } from "./access-token";

export type Asked<T> = { kind: "asked"; viewer: Viewer | null; value: T } | { kind: "unreadable" };

function viewerOf(result: TokenResult): Viewer | null {
  switch (result.kind) {
    case "token":
      return { subject: result.subject, session: result.session, name: result.name };
    case "unavailable":
      return result.viewer;
    case "noSession":
    case "refused":
      return null;
  }
}

export async function asViewer<T>(run: (viewer: Viewer | null) => Promise<T>): Promise<Asked<T>> {
  const result = await readToken();
  if (result.kind === "unavailable" && !result.viewer) return { kind: "unreadable" };
  const viewer = viewerOf(result);
  return { kind: "asked", viewer, value: await run(viewer) };
}

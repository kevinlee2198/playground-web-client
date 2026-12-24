import "server-only";
import { PagePerson } from "@/components/auth/page-person";
import { PageNotLoaded } from "@/components/playground/page-not-loaded";
import { SignInState } from "@/components/playground/sign-in-state";
import type { Viewer } from "@/lib/graphql/access-token";
import { asViewer } from "@/lib/graphql/as-viewer";
import type { ReactElement, ReactNode } from "react";

type Render<TViewer> = (viewer: TViewer) => Promise<ReactNode>;

export function pageFor(needs: "person", render: Render<Viewer>): Promise<ReactNode>;
export function pageFor(needs: "anyone", render: Render<Viewer | null>): Promise<ReactNode>;
export async function pageFor(
  ...[needs, render]: ["person", Render<Viewer>] | ["anyone", Render<Viewer | null>]
): Promise<ReactNode> {
  const asked = await asViewer(async (viewer) => {
    if (needs === "anyone") return render(viewer);
    return viewer ? render(viewer) : <SignInState />;
  });
  if (asked.kind === "unreadable") return <PageNotLoaded />;
  const subject = asked.viewer?.subject ?? null;
  return (
    <PagePerson key={subject ?? "nobody"} subject={subject}>
      {asked.value}
    </PagePerson>
  );
}

export async function loadingForPerson(skeleton: ReactElement): Promise<ReactElement> {
  const asked = await asViewer(async () => null);
  return asked.kind === "asked" && !asked.viewer ? <SignInState /> : skeleton;
}

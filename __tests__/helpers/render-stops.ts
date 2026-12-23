import { DynamicServerError } from "next/dist/client/components/hooks-server-context";
import { notFound, redirect } from "next/navigation";

function thrownBy(work: () => never): Error {
  try {
    work();
  } catch (error) {
    if (error instanceof Error) return error;
  }
  throw new Error("Nothing was thrown");
}

export const NEXT_STOPS: [string, Error][] = [
  ["notFound()", thrownBy(notFound)],
  ["redirect()", thrownBy(() => redirect("/"))],
  ["the end of static generation", new DynamicServerError("cookies()")],
];

export const RENDER_STOPS: [string, Error][] = [
  ...NEXT_STOPS,
  ["an ordinary error", new Error("broken")],
];

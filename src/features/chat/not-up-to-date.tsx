import { LoadError } from "@/components/playground/load-error";
import type { ComponentProps } from "react";

export function NotUpToDate(props: Omit<ComponentProps<typeof LoadError>, "className">) {
  return <LoadError {...props} className="shrink-0 flex-row border-b px-4 py-2" />;
}

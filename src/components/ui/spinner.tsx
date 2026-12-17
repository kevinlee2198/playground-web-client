import { Loader2Icon } from "lucide-react";

import { cn } from "@/lib/utils";

function Spinner({
  className,
  ...props
}: Omit<React.ComponentProps<"svg">, "role" | "aria-label" | "aria-hidden">) {
  return (
    <Loader2Icon
      data-slot="spinner"
      className={cn("size-4 animate-spin", className)}
      {...props}
      aria-hidden
    />
  );
}

export { Spinner };

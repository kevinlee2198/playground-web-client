import { cn } from "@/lib/utils";

const HEX_CODE_OR_NAME = /^(#[0-9a-f]{3,8}|[a-z]+)$/i;

export function TeamMark({ color, className }: { color: string | null; className?: string }) {
  const style =
    color && HEX_CODE_OR_NAME.test(color) ? { backgroundColor: color } : undefined;

  return (
    <span
      aria-hidden="true"
      className={cn("size-5 shrink-0 rounded-full border bg-muted", className)}
      style={style}
    />
  );
}

import { cn } from "@/lib/utils";

export function newCountText(count: number): string {
  return count > 9 ? "9+" : count.toString();
}

interface NewCountProps {
  count: number;
  className: string;
}

export function NewCount({ count, className }: NewCountProps) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "absolute flex items-center justify-center rounded-full bg-live text-live-foreground text-xs font-display font-bold",
        count > 9 ? "h-5 min-w-5 px-1" : "h-4 w-4",
        className,
      )}
    >
      {newCountText(count)}
    </span>
  );
}

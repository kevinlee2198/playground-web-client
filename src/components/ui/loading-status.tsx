import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";

interface LoadingStatusProps {
  loading: boolean;
  label: string;
  size?: "default" | "lg";
  className?: string;
}

function LoadingStatus({
  loading,
  label,
  size = "default",
  className,
}: LoadingStatusProps) {
  return (
    <div role="status">
      {loading ? (
        <div
          className={cn(
            "flex justify-center text-muted-foreground",
            className,
          )}
        >
          <Spinner className={cn(size === "lg" && "size-6")} />
          <span className="sr-only">{label}</span>
        </div>
      ) : null}
    </div>
  );
}

export { LoadingStatus };

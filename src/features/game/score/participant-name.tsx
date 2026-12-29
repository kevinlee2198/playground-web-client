import { WinnerMark } from "@/components/game/score/winner-mark";
import { cn } from "@/lib/utils";

interface ParticipantNameProps {
  name: string;
  size?: "sm" | "lg";
  isWinner?: boolean;
  isLoser?: boolean;
}

export function ParticipantName({
  name,
  size = "sm",
  isWinner = false,
  isLoser = false,
}: ParticipantNameProps) {
  return (
    <p
      className={cn(
        "truncate font-semibold font-heading",
        size === "lg" ? "text-base sm:text-lg" : "text-sm",
        isLoser ? "text-muted-foreground" : null,
      )}
    >
      {isWinner ? <WinnerMark className="mr-1" /> : null}
      {name}
    </p>
  );
}

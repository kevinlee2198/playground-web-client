import { Badge } from "@/components/ui/badge";
import { UserPlus } from "lucide-react";

interface FoundPersonProps {
  name: string;
  username?: string;
  group?: string;
  takenAs: string | null;
  onChoose: () => void;
}

export function FoundPerson({ name, username, group, takenAs, onChoose }: FoundPersonProps) {
  const label = (
    <div className="min-w-0 wrap-anywhere">
      <span className="text-sm">{name}</span>
      {username ? (
        <span className="ml-2 text-xs text-muted-foreground">@{username}</span>
      ) : null}
      {group ? (
        <>
          {" "}
          <span className="ml-1 text-xs text-muted-foreground">{group}</span>
        </>
      ) : null}
    </div>
  );

  return takenAs ? (
    <div className="flex min-h-11 items-center justify-between p-2">
      {label}
      <Badge variant="secondary">{takenAs}</Badge>
    </div>
  ) : (
    <button
      type="button"
      className="flex w-full min-h-11 items-center justify-between rounded-md p-2 text-left hover:bg-accent"
      onClick={onChoose}
    >
      {label}
      <UserPlus className="h-4 w-4 shrink-0 text-muted-foreground" />
    </button>
  );
}

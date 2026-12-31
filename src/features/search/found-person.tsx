import { Badge } from "@/components/ui/badge";
import type { UserSearchResultFragment } from "@/features/search/user-search-result.generated";
import { getFullName } from "@/lib/utils";
import { UserPlus } from "lucide-react";

interface FoundPersonProps {
  user: UserSearchResultFragment;
  takenAs: string | null;
  onChoose: (user: UserSearchResultFragment) => void;
}

export function FoundPerson({ user, takenAs, onChoose }: FoundPersonProps) {
  const name = (
    <div>
      <span className="text-sm">{getFullName(user)}</span>
      <span className="ml-2 text-xs text-muted-foreground">@{user.username}</span>
    </div>
  );

  return takenAs ? (
    <div className="flex min-h-11 items-center justify-between p-2">
      {name}
      <Badge variant="secondary">{takenAs}</Badge>
    </div>
  ) : (
    <button
      type="button"
      className="flex w-full min-h-11 items-center justify-between rounded-md p-2 text-left hover:bg-accent"
      onClick={() => onChoose(user)}
    >
      {name}
      <UserPlus className="h-4 w-4 shrink-0 text-muted-foreground" />
    </button>
  );
}

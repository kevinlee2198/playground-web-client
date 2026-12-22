import { Badge } from "@/components/ui/badge";
import type { GameStatus } from "@/graphql/enums.generated";
import { GameStatusBadgeVariant } from "@/lib/constants";
import { useTranslations } from "next-intl";

interface GameStatusBadgeProps {
  status: GameStatus;
}

export function GameStatusBadge({ status }: GameStatusBadgeProps) {
  const t = useTranslations("game.status");
  const variant = GameStatusBadgeVariant[status];
  const text = t(status);

  return (
    <Badge variant={variant}>{text}</Badge>
  );
}

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { MoreHorizontal } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

interface RowMenuProps {
  id: string;
  name: string;
  disabled: boolean;
  children: ReactNode;
}

export function RowMenu({ id, name, disabled, children }: RowMenuProps) {
  const t = useTranslations("game.participants");

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={disabled}
        render={
          <Button
            focusableWhenDisabled
            id={id}
            variant="ghost"
            size="icon"
            aria-label={t("memberOptions", { name })}
            className="-mr-2 min-h-11 min-w-11"
          />
        }
      >
        <MoreHorizontal aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">{children}</DropdownMenuContent>
    </DropdownMenu>
  );
}

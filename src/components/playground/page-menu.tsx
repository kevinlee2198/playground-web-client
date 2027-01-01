import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { MoreHorizontal } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode, Ref } from "react";

interface PageMenuProps {
  ref: Ref<HTMLButtonElement>;
  children: ReactNode;
}

export function PageMenu({ ref, children }: PageMenuProps) {
  const t = useTranslations("common.actions");

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            ref={ref}
            variant="outline"
            size="icon"
            aria-label={t("moreOptions")}
            className="min-h-11 min-w-11"
          />
        }
      >
        <MoreHorizontal aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">{children}</DropdownMenuContent>
    </DropdownMenu>
  );
}

"use client";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { Edit, Flag, MoreHorizontal, Reply, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";

interface MessageActionsMenuProps {
  ref: React.Ref<HTMLButtonElement>;
  onReply?: () => void;
  onEdit?: () => void;
  onReport?: () => void;
  onDelete?: () => void;
  className?: string;
}

export function MessageActionsMenu({
  ref,
  onReply,
  onEdit,
  onReport,
  onDelete,
  className,
}: MessageActionsMenuProps) {
  const t = useTranslations("chat.message");
  const tReport = useTranslations("report");
  const tCommon = useTranslations("common");

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        ref={ref}
        render={
          <Button
            variant="ghost"
            size="icon"
            aria-label={tCommon("actions.moreOptions")}
            className={cn(
              "size-11 opacity-0 group-hover/message:opacity-100 group-focus-within/message:opacity-100 [@media(hover:none)]:opacity-100 transition-opacity md:[@media(hover:hover)]:size-6",
              className,
            )}
          />
        }
      >
        <MoreHorizontal className="h-4 w-4 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {onReply && (
          <DropdownMenuItem onClick={onReply}>
            <Reply className="mr-2 h-4 w-4" />
            {t("reply")}
          </DropdownMenuItem>
        )}
        {onEdit && (
          <DropdownMenuItem onClick={onEdit}>
            <Edit className="mr-2 h-4 w-4" />
            {tCommon("actions.edit")}
          </DropdownMenuItem>
        )}
        {onReport && (
          <DropdownMenuItem onClick={onReport}>
            <Flag className="mr-2 h-4 w-4" />
            {tReport("report")}
          </DropdownMenuItem>
        )}
        {onDelete && (
          <DropdownMenuItem onClick={onDelete} variant="destructive">
            <Trash2 className="mr-2 h-4 w-4" />
            {tCommon("actions.delete")}
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

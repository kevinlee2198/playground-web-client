"use client";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { LeaveQuestion } from "@/features/membership/leave-question";
import { LogOut, MoreHorizontal } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";

interface LeagueActionsProps {
  leagueId: string;
  canLeave: boolean;
}

export function LeagueActions({ leagueId, canLeave }: LeagueActionsProps) {
  const t = useTranslations();
  const [isAsking, setIsAsking] = useState(false);
  const menuRef = useRef<HTMLButtonElement>(null);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              ref={menuRef}
              variant="outline"
              size="icon"
              aria-label={t("common.actions.moreOptions")}
              className="min-h-11 min-w-11"
            />
          }
        >
          <MoreHorizontal aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem variant="destructive" onClick={() => setIsAsking(true)}>
            <LogOut aria-hidden="true" />
            {t("leagues.leave.action")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <LeaveQuestion
        of={{ leagueId }}
        canLeave={canLeave}
        open={isAsking}
        onClose={() => setIsAsking(false)}
        finalFocus={() => menuRef.current}
      />
    </>
  );
}

"use client";

import { PageMenu } from "@/components/playground/page-menu";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { LeaveQuestion } from "@/features/membership/leave-question";
import { LogOut } from "lucide-react";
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
      <PageMenu ref={menuRef}>
        <DropdownMenuItem variant="destructive" onClick={() => setIsAsking(true)}>
          <LogOut aria-hidden="true" />
          {t("leagues.leave.action")}
        </DropdownMenuItem>
      </PageMenu>

      <LeaveQuestion
        of={{ leagueId }}
        canLeave={canLeave}
        canClose={false}
        open={isAsking}
        onClose={() => setIsAsking(false)}
        finalFocus={() => menuRef.current}
      />
    </>
  );
}

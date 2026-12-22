"use client";

import { Tooltip, TooltipContent } from "@/components/ui/tooltip";
import { Tooltip as TooltipPrimitive } from "@base-ui/react/tooltip";
import { useState } from "react";

export interface GridTooltipPayload {
  text: string;
  translate?: "no";
}

export type GridTooltipHandle = TooltipPrimitive.Handle<GridTooltipPayload>;

export function useGridTooltip(): GridTooltipHandle {
  return useState(() => TooltipPrimitive.createHandle<GridTooltipPayload>())[0];
}

function showsWholeText(trigger: Element): boolean {
  const text = trigger.querySelector("[data-truncate]");
  return text !== null && text.scrollWidth <= text.clientWidth;
}

export function GridTooltip({ handle }: { handle: GridTooltipHandle }) {
  return (
    <Tooltip
      handle={handle}
      onOpenChange={(open, details) => {
        if (open && details.trigger && showsWholeText(details.trigger)) {
          details.cancel();
          handle.close();
        }
      }}
    >
      {({ payload }) => (
        <TooltipContent translate={payload?.translate}>{payload?.text}</TooltipContent>
      )}
    </Tooltip>
  );
}

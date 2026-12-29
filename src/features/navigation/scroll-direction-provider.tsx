"use client";

import type { ScrollDirection } from "@/features/navigation/use-scroll-direction";
import { useScrollDirection } from "@/features/navigation/use-scroll-direction";
import type { ReactNode } from "react";
import { createContext, useContext } from "react";

const ScrollDirectionContext = createContext<ScrollDirection>("idle");

interface ScrollDirectionProviderProps {
  children: ReactNode;
}

export function ScrollDirectionProvider({
  children,
}: ScrollDirectionProviderProps): ReactNode {
  const direction = useScrollDirection({ threshold: 10 });
  return (
    <ScrollDirectionContext value={direction}>
      {children}
    </ScrollDirectionContext>
  );
}

export function useScrollDirectionContext(): ScrollDirection {
  return useContext(ScrollDirectionContext);
}

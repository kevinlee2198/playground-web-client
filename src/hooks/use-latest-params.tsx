"use client";

import { usePathname, useRouter } from "@/i18n/navigation";
import { useSearchParams } from "next/navigation";
import {
  createContext,
  startTransition,
  useContext,
  useLayoutEffect,
  useOptimistic,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from "react";

type ChangeParams = (
  changes: Record<string, string | null>,
  navigate?: "push" | "replace" | "withoutReading",
) => void;

interface LatestParams {
  latestParams: URLSearchParams;
  changeParams: ChangeParams;
  isOpening: boolean;
  hasOpened: boolean;
}

const LatestParamsContext = createContext<LatestParams | null>(null);

function useStayInPlaceWhenReadAgain(page: ReactNode, search: string) {
  const shown = useRef({ page, search });

  useLayoutEffect(() => {
    const isReadAgain = page !== shown.current.page && search === shown.current.search;
    shown.current = { page, search };
    if (!isReadAgain) return;

    // Next.js scrolls to the top when it first reads a page after pushState changed its address.
    const top = window.scrollY;
    queueMicrotask(() => {
      if (window.scrollY !== top) window.scrollTo({ top, behavior: "instant" });
    });
  }, [page, search]);
}

export function LatestParamsProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  useStayInPlaceWhenReadAgain(children, searchParams.toString());
  const [latestParams, setLatestParams] = useOptimistic<URLSearchParams>(searchParams);
  const [isOpening, startOpening] = useTransition();
  const [hasOpened, setHasOpened] = useState(false);

  const changeParams: ChangeParams = (changes, navigate = "push") => {
    const params = new URLSearchParams(latestParams);
    for (const [key, value] of Object.entries(changes)) {
      if (value) {
        params.set(key, value);
      } else {
        params.delete(key);
      }
    }
    if (params.toString() === latestParams.toString()) return;

    // Next.js drops a navigation still under way when another starts, also for pushState. The push
    // takes its place: a replace would overwrite the page the person came from.
    const step = isOpening ? "push" : navigate;
    if (step === "withoutReading") {
      startTransition(() => {
        setLatestParams(params);
        window.history.pushState(null, "", `?${params}`);
      });
    } else {
      startOpening(() => {
        setLatestParams(params);
        setHasOpened(true);
        return router[step](`${pathname}?${params}`, { scroll: false });
      });
    }
  };

  return (
    <LatestParamsContext value={{ latestParams, changeParams, isOpening, hasOpened }}>
      {children}
    </LatestParamsContext>
  );
}

export function useLatestParams(): LatestParams {
  const latest = useContext(LatestParamsContext);
  if (!latest) throw new Error("useLatestParams needs a LatestParamsProvider around the page");
  return latest;
}

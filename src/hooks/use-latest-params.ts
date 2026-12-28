import { usePathname, useRouter } from "@/i18n/navigation";
import { useSearchParams } from "next/navigation";
import { useOptimistic, useTransition } from "react";

export type ChangeParams = (
  changes: Record<string, string | null>,
  navigate?: "push" | "replace",
) => void;

interface LatestParams {
  latestParams: URLSearchParams;
  changeParams: ChangeParams;
  isOpening: boolean;
}

export function useLatestParams(): LatestParams {
  const router = useRouter();
  const pathname = usePathname();
  const [latestParams, setLatestParams] = useOptimistic<URLSearchParams>(useSearchParams());
  const [isOpening, startOpening] = useTransition();

  const changeParams: ChangeParams = (changes, navigate = "push") => {
    const params = new URLSearchParams(latestParams);
    for (const [key, value] of Object.entries(changes)) {
      if (value) {
        params.set(key, value);
      } else {
        params.delete(key);
      }
    }
    startOpening(() => {
      setLatestParams(params);
      return router[navigate](`${pathname}?${params.toString()}`, { scroll: false });
    });
  };

  return { latestParams, changeParams, isOpening };
}

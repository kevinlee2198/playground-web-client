import { useLastsLonger } from "@/hooks/use-lasts-longer";
import { usePathname, useRouter } from "@/i18n/navigation";
import { useTransition } from "react";

const SHOW_LOADING_AFTER_MS = 300;

export function useOpenList(): [isSlow: boolean, openList: (params: URLSearchParams) => void] {
  const router = useRouter();
  const pathname = usePathname();
  const [isOpening, startOpening] = useTransition();
  const isSlow = useLastsLonger(isOpening, SHOW_LOADING_AFTER_MS);

  function openList(params: URLSearchParams) {
    startOpening(() => router.push(`${pathname}?${params.toString()}`, { scroll: false }));
  }

  return [isSlow, openList];
}

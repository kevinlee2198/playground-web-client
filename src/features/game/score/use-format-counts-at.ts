import { useFormatForViewer } from "@/hooks/use-format-for-viewer";

export function useFormatCountsAt() {
  const format = useFormatForViewer();
  return (countsAt: string) => {
    const date = new Date(countsAt);
    const day = format(date, { weekday: "long" });
    const time = format(date, { hour: "numeric", minute: "2-digit" });
    return day ? `${day} ${time}` : "";
  };
}

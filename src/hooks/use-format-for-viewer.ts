import { useFormatter, type DateTimeFormatOptions } from "next-intl";
import { useViewerTimeZone } from "@/hooks/use-viewer-time-zone";

export function useFormatForViewer() {
  const format = useFormatter();
  const timeZone = useViewerTimeZone();
  return (date: Date, options: DateTimeFormatOptions) =>
    timeZone ? format.dateTime(date, { ...options, timeZone }) : "";
}

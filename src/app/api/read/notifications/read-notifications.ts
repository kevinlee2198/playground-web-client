import { readFrom } from "@/lib/read-from";
import type { GET } from "./route";

export const readNotifications = readFrom<typeof GET>("/api/read/notifications");

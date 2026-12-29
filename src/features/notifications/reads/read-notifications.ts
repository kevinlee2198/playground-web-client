import { readFrom } from "@/lib/read-from";
import type { GET } from "@/app/api/read/notifications/route";

export const readNotifications = readFrom<typeof GET>("/api/read/notifications");

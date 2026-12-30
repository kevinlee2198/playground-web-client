import { readFrom } from "@/lib/read-from";
import type { GET } from "@/app/api/read/guests/route";

export const readGuests = readFrom<typeof GET>("/api/read/guests");

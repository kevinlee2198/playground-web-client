import type { GET } from "@/app/api/read/members/route";
import { readFrom } from "@/lib/read-from";

export const readMembers = readFrom<typeof GET>("/api/read/members");

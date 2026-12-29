import { readFrom } from "@/lib/read-from";
import type { GET } from "@/app/api/read/search-users/route";

export const readSearchUsers = readFrom<typeof GET>("/api/read/search-users");

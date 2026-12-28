import { readFrom } from "@/lib/read-from";
import type { GET } from "./route";

export const readSearchUsers = readFrom<typeof GET>("/api/read/search-users");

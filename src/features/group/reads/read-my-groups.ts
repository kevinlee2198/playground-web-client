import { readFrom } from "@/lib/read-from";
import type { GET } from "@/app/api/read/my-groups/route";

export const readMyGroups = readFrom<typeof GET>("/api/read/my-groups");

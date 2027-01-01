import { readFrom } from "@/lib/read-from";
import type { GET } from "@/app/api/read/group-people/route";

export const readGroupPeople = readFrom<typeof GET>("/api/read/group-people");

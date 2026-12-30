import { readFrom } from "@/lib/read-from";
import type { GET } from "@/app/api/read/my-leagues/route";

export const readMyLeagues = readFrom<typeof GET>("/api/read/my-leagues");

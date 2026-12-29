import { readFrom } from "@/lib/read-from";
import type { POST } from "@/app/api/read/place-search/route";

export const readPlaceSearch = readFrom<typeof POST>("/api/read/place-search", "POST");

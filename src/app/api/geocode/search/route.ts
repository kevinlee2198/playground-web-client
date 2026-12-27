import { GeoapifyProvider } from "@/lib/geocoding/geoapify-provider";
import type { GeocodeSearchResponse } from "@/lib/geocoding/types";
import { InProcessTokenBucketRateLimiter } from "@/lib/in-process-rate-limiter";
import { NextRequest, NextResponse } from "next/server";

const provider = new GeoapifyProvider();
const limiter = new InProcessTokenBucketRateLimiter(5, 200);
const MAX_QUERY_LENGTH = 200;

export async function GET(request: NextRequest): Promise<NextResponse> {
  const q = request.nextUrl.searchParams.get("q");

  if (!q || q.trim().length < 2 || q.length > MAX_QUERY_LENGTH) {
    return NextResponse.json({
      suggestions: [],
    } satisfies GeocodeSearchResponse);
  }

  if (!limiter.tryAcquire()) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  try {
    const suggestions = await provider.search(q.trim(), 5);
    return NextResponse.json({ suggestions } satisfies GeocodeSearchResponse);
  } catch (error) {
    console.error(
      `Geocoding search failed: ${error instanceof Error ? error.message : "unknown error"}`,
    );
    return NextResponse.json(
      { error: "Geocoding service unavailable" },
      { status: 502 },
    );
  }
}

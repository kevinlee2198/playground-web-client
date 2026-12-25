import { readToken } from "@/lib/graphql/access-token";
import type { LiveToken } from "@/lib/graphql/live-token";

export async function POST(): Promise<Response> {
  const result = await readToken();
  switch (result.kind) {
    case "token": {
      await result.keep();
      const { token, expiresAt, subject } = result;
      return Response.json({ token, expiresAt, subject } satisfies LiveToken);
    }
    case "noSession":
    case "refused":
      return Response.json(null);
    case "unavailable":
      return new Response(null, { status: 503 });
  }
}

export interface LiveToken {
  token: string;
  expiresAt: number | null;
  subject: string;
}

export async function readLiveToken(): Promise<LiveToken | null> {
  const response = await fetch("/api/live-token", { method: "POST" });
  if (!response.ok) throw new Error(`The live token answered ${response.status}`);
  return response.json();
}

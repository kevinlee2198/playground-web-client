import type { NewAthleteInput } from "@/graphql/inputs.generated";
import { useState } from "react";

export function useRequestIds() {
  const [requestIds] = useState(() => new Map<string, string>());

  return {
    requestIdFor(athlete: NewAthleteInput): string {
      const key = JSON.stringify(athlete);
      const requestId = requestIds.get(key) ?? crypto.randomUUID();
      requestIds.set(key, requestId);
      return requestId;
    },
    forget(athlete: NewAthleteInput): void {
      requestIds.delete(JSON.stringify(athlete));
    },
  };
}

import { addAthlete } from "@/features/game-page/participant-actions";
import type { AddAthleteInput } from "@/graphql/inputs.generated";
import type { useChange } from "@/hooks/use-change";
import { useState } from "react";
import { useInputRefusal } from "./use-input-refusal";

export function useJoin(
  send: ReturnType<typeof useChange>[1],
  place: Omit<AddAthleteInput, "requestId">,
): () => void {
  const showInputRefusal = useInputRefusal();
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());

  return () =>
    send((owner) => addAthlete(owner, { requestId, ...place }), {
      worked: () => setRequestId(crypto.randomUUID()),
      input: showInputRefusal,
    });
}

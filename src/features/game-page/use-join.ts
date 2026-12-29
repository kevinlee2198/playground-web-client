import { toast } from "@/components/ui/toast";
import { addAthlete } from "@/features/game-page/participant-actions";
import type { AddAthleteInput } from "@/graphql/inputs.generated";
import type { useChange } from "@/hooks/use-change";
import { useTranslations } from "next-intl";
import { useState } from "react";

export function useJoin(
  [, send]: ReturnType<typeof useChange>,
  place: Omit<AddAthleteInput, "requestId">,
): () => void {
  const t = useTranslations("common.outcomes");
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());

  return () =>
    send((owner) => addAthlete(owner, { requestId, ...place }), {
      worked: () => setRequestId(crypto.randomUUID()),
      input: () => toast.add({ title: t("failed"), type: "error" }),
    });
}

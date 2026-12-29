import { toast } from "@/components/ui/toast";
import { addAthlete } from "@/features/game-page/participant-actions";
import type { AddAthleteInput } from "@/graphql/inputs.generated";
import type { useChange } from "@/hooks/use-change";
import { useRouter } from "@/i18n/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";

export function useJoin(
  send: ReturnType<typeof useChange>[1],
  place: Omit<AddAthleteInput, "requestId">,
): () => void {
  const t = useTranslations("common.outcomes");
  const router = useRouter();
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());

  return () =>
    send((owner) => addAthlete(owner, { requestId, ...place }), {
      worked: () => setRequestId(crypto.randomUUID()),
      input: () => {
        toast.add({ title: t("refused"), type: "error" });
        router.refresh();
      },
    });
}

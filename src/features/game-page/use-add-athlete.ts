import { toast } from "@/components/ui/toast";
import { addAthlete } from "@/features/game-page/participant-actions";
import type { AddAthleteInput, NewAthleteInput } from "@/graphql/inputs.generated";
import type { useChange } from "@/hooks/use-change";
import { useRequestIds } from "@/hooks/use-request-ids";
import { useRouter } from "@/i18n/navigation";
import { useTranslations } from "next-intl";

export function useAddAthlete(send: ReturnType<typeof useChange>[1]) {
  const t = useTranslations("common.outcomes");
  const router = useRouter();
  const { requestIdFor, forget } = useRequestIds<NewAthleteInput>();

  return (
    place: Omit<AddAthleteInput, "requestId">,
    onAdded?: () => void,
    readAgain?: () => void,
  ): void => {
    const requestId = requestIdFor(place.athlete);
    send((owner) => addAthlete(owner, { requestId, ...place }), {
      worked: () => {
        forget(place.athlete);
        onAdded?.();
      },
      input: () => {
        toast.add({ title: t("refused"), type: "error" });
        router.refresh();
        readAgain?.();
      },
      readAgain,
    });
  };
}

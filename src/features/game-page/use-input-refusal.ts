import { toast } from "@/components/ui/toast";
import { useRouter } from "@/i18n/navigation";
import { useTranslations } from "next-intl";

export function useInputRefusal(): () => void {
  const t = useTranslations("common.outcomes");
  const router = useRouter();

  return () => {
    toast.add({ title: t("refused"), type: "error" });
    router.refresh();
  };
}

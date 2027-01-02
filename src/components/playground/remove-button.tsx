import { Button } from "@/components/ui/button";
import { X } from "lucide-react";
import { useTranslations } from "next-intl";

interface RemoveButtonProps {
  name: string;
  disabled?: boolean;
  onClick: () => void;
}

export function RemoveButton({ name, disabled, onClick }: RemoveButtonProps) {
  const t = useTranslations("common.actions");

  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={t("removePerson", { name })}
      className="-mr-2 min-h-11 min-w-11"
      disabled={disabled}
      onClick={onClick}
    >
      <X aria-hidden="true" />
    </Button>
  );
}

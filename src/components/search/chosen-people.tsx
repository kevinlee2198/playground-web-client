import { Badge } from "@/components/ui/badge";
import { X } from "lucide-react";
import { useTranslations } from "next-intl";

interface ChosenPeopleProps {
  people: { id: string; name: string }[];
  onRemove: (userId: string) => void;
}

export function ChosenPeople({ people, onRemove }: ChosenPeopleProps) {
  const t = useTranslations("common.actions");

  if (people.length === 0) return null;

  return (
    <div className="flex flex-wrap gap-2">
      {people.map(({ id, name }) => (
        <Badge
          key={id}
          variant="secondary"
          className="flex max-w-full items-center gap-1 pr-1"
        >
          <span className="truncate">{name}</span>
          <button
            type="button"
            onClick={() => onRemove(id)}
            className="ml-1 rounded-full p-0.5 hover:bg-muted-foreground/20"
            aria-label={t("removePerson", { name })}
          >
            <X className="h-3 w-3" />
          </button>
        </Badge>
      ))}
    </div>
  );
}

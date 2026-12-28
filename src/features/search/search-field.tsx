import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { Autocomplete } from "@base-ui/react/autocomplete";
import { Search } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ComponentProps } from "react";

export function SearchField({ className, ...props }: ComponentProps<typeof Input>) {
  const t = useTranslations("search");

  return (
    <div className="relative">
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
      />
      <Autocomplete.Input
        render={
          <Input
            placeholder={t("placeholder")}
            aria-label={t("placeholder")}
            className={cn("pl-8", className)}
            {...props}
          />
        }
      />
    </div>
  );
}

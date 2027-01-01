import { TypographyH2 } from "@/components/ui/typography";
import { useId, type ReactNode } from "react";

interface DivisionSectionProps {
  name: string;
  menu?: ReactNode;
  children: ReactNode;
}

export function DivisionSection({ name, menu, children }: DivisionSectionProps) {
  const headingId = useId();

  return (
    <section aria-labelledby={headingId} className="space-y-2">
      <div className="flex min-h-11 items-center justify-between gap-2">
        <TypographyH2
          id={headingId}
          className="min-w-0 border-b-0 pb-0 text-lg tracking-normal wrap-anywhere"
        >
          {name}
        </TypographyH2>
        {menu}
      </div>
      {children}
    </section>
  );
}

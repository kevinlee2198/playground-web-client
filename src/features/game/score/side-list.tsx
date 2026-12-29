import { TypographyP } from "@/components/ui/typography";
import { cn } from "@/lib/utils";

interface SideListProps {
  sides: { id: string; name: string; total: number | null }[];
  className?: string;
}

export function SideList({ sides, className }: SideListProps) {
  return (
    <ul className={cn("space-y-1", className)}>
      {sides.map(({ id, name, total }) => (
        <li key={id} className="flex items-baseline justify-between gap-3">
          <TypographyP className="min-w-0 leading-snug font-medium wrap-anywhere">{name}</TypographyP>
          {total === null ? null : (
            <TypographyP className="leading-snug font-semibold tabular-nums">{total}</TypographyP>
          )}
        </li>
      ))}
    </ul>
  );
}

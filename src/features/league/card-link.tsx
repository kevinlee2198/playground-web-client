import { Link } from "@/i18n/navigation";
import type { ReactNode } from "react";

interface CardLinkProps {
  href: string;
  children: ReactNode;
}

export function CardLink({ href, children }: CardLinkProps) {
  return (
    <Link
      href={href}
      className="flex h-full touch-manipulation items-center gap-3 rounded-xl border bg-card p-3 text-card-foreground transition-colors hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      {children}
    </Link>
  );
}

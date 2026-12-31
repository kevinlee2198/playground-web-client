import { Link } from "@/i18n/navigation";
import type { ReadResult } from "@/lib/graphql/read-for";
import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

export function staffMetadata(read: ReadResult<unknown>, title: string): Metadata {
  if (read.kind === "loaded") return { title: `${title} | Playground` };
  if (read.kind === "failed") return {};
  notFound();
}

export function StaffPage({ isList = false, children }: { isList?: boolean; children: ReactNode }) {
  const t = useTranslations("report.staff");

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-6 sm:px-6">
      {isList ? null : (
        <Link href="/reports" className="-my-2 self-start py-2 text-sm underline hover:text-primary">
          {t("title")}
        </Link>
      )}
      {children}
    </div>
  );
}

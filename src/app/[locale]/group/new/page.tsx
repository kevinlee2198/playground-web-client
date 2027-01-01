import { pageFor } from "@/components/playground/page-for";
import { TypographyH1 } from "@/components/ui/typography";
import { NewGroupForm } from "@/features/group/new-group-form";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("groups");
  return { title: t("new.title"), robots: { index: false } };
}

export default function NewGroupPage() {
  return pageFor("person", renderNewGroup);
}

async function renderNewGroup() {
  const t = await getTranslations("groups");

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <TypographyH1 className="mb-6 text-left text-3xl">{t("new.title")}</TypographyH1>
      <NewGroupForm />
    </div>
  );
}

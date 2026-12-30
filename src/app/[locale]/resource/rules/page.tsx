import { TypographyH1, TypographyH2, TypographyLead, TypographyP } from "@/components/ui/typography";
import { Link } from "@/i18n/navigation";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

export const metadata: Metadata = { title: "Rules | Playground" };

const RULES = [
  "threats",
  "minors",
  "intimatePictures",
  "abuse",
  "privateDetails",
  "fakeAccounts",
  "spam",
] as const;

export default async function RulesPage() {
  const t = await getTranslations("pages.rules");
  const tContact = await getTranslations("pages.contact");
  const email = tContact("email");

  return (
    <>
      <section className="bg-accent py-16 sm:py-24">
        <div className="mx-auto max-w-4xl px-6 text-center">
          <TypographyH1>{t("hero.title")}</TypographyH1>
          <TypographyLead className="mt-4">{t("hero.subtitle")}</TypographyLead>
        </div>
      </section>

      <div className="mx-auto flex max-w-2xl flex-col gap-10 px-6 py-12 sm:py-16">
        <section>
          <TypographyH2 className="mb-6">{t("list.title")}</TypographyH2>
          <ul className="flex list-disc flex-col gap-3 pl-6">
            {RULES.map((key) => (
              <TypographyP key={key} as="li">
                {t(`list.${key}`)}
              </TypographyP>
            ))}
          </ul>
        </section>

        <section className="flex flex-col gap-4">
          <TypographyH2 className="mb-2">{t("consequences.title")}</TypographyH2>
          <TypographyP>
            {t.rich("consequences.report", {
              contact: (text) => (
                <Link href="/resource/contact" className="underline hover:text-primary">
                  {text}
                </Link>
              ),
            })}
          </TypographyP>
          <TypographyP>{t("consequences.action")}</TypographyP>
          <TypographyP>
            {t.rich("mistake", {
              email,
              mail: (text) => (
                <a href={`mailto:${email}`} className="underline hover:text-primary">
                  {text}
                </a>
              ),
            })}
          </TypographyP>
        </section>
      </div>
    </>
  );
}

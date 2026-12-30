import { Card, CardContent } from "@/components/ui/card";
import {
  TypographyH1,
  TypographyH2,
  TypographyLead,
  TypographyP,
} from "@/components/ui/typography";
import { Link } from "@/i18n/navigation";
import { Mail } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

export const metadata: Metadata = { title: "Contact and reports | Playground" };

const REPORT_SENTENCES = [
  "inTheApp",
  "byEmail",
  "inAChat",
  "noAccess",
  "intimatePicture",
] as const;

export default async function ContactPage() {
  const t = await getTranslations("pages.contact");
  const tFooter = await getTranslations("nav.footer");

  return (
    <>
      <section className="bg-accent py-16 sm:py-24">
        <div className="mx-auto max-w-4xl px-6 text-center">
          <TypographyH1>{tFooter("contact")}</TypographyH1>
          <TypographyLead className="mt-4">
            {t.rich("hero.subtitle", {
              rules: (text) => (
                <Link href="/resource/rules" className="underline hover:text-primary">
                  {text}
                </Link>
              ),
            })}
          </TypographyLead>
        </div>
      </section>

      <div className="relative z-10 -mt-8 mx-auto max-w-lg px-6">
        <Card>
          <CardContent>
            <div className="flex items-center gap-3">
              <Mail className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
              <TypographyP>
                <a href={`mailto:${t("email")}`} className="underline hover:text-primary">
                  {t("email")}
                </a>
              </TypographyP>
            </div>
          </CardContent>
        </Card>
      </div>

      <section className="mx-auto max-w-2xl px-6 py-12 sm:py-16">
        <TypographyH2 className="mb-6">{t("report.title")}</TypographyH2>
        <div className="flex flex-col gap-4">
          {REPORT_SENTENCES.map((key) => (
            <TypographyP key={key}>
              {t.rich(`report.${key}`, { strong: (text) => <strong>{text}</strong> })}
            </TypographyP>
          ))}
        </div>
      </section>
    </>
  );
}
